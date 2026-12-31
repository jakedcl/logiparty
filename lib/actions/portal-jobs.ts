"use server";

import { randomUUID } from "crypto";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { activityLogInsert, activityLogInsertIf } from "@/lib/activity/log";
import { notifyManagers } from "@/lib/email/notify";
import { canAccessClientPortal } from "@/lib/auth/permissions";
import { clientOnlyActor, db, withOrgQueries, withOrgQuery } from "@/lib/db";
import { activityLogs, clientUsers, jobs, type Job } from "@/lib/db/schema";
import {
  forPortal,
  staffMayHaveWrittenNotes,
  type PortalJob,
} from "@/lib/jobs/portal-notes";
import { getSessionClientCompany, requireSession } from "@/lib/org/context";
import { getOrgTimeZone } from "@/lib/org/time-zone";
import { parseDateTimeLocal, toDateTimeLocalValue } from "@/lib/time/zone";

async function requirePortalClient() {
  const session = await requireSession();
  if (!canAccessClientPortal(session.user)) throw new Error("Forbidden");
  if (!db) throw new Error("Database not configured");
  const company = await getSessionClientCompany(session);
  if (!company) throw new Error("Your account is not linked to a client company");
  return { session, company };
}

function parseOptionalDate(
  raw: FormDataEntryValue | null,
  timeZone: string
): Date | null {
  const value = String(raw ?? "").trim();
  if (!value) return null;
  // datetime-local values are wall-clock times in the workspace zone, not server time.
  const d = parseDateTimeLocal(value, timeZone);
  if (!d) throw new Error("Invalid date/time");
  return d;
}

/** Notes are left out here; open the job to see them. */
export async function listPortalJobs(orgId: string): Promise<PortalJob[]> {
  const { session, company } = await requirePortalClient();
  if (session.user.orgId !== orgId) throw new Error("Forbidden");

  const rows = await withOrgQuery<Job[]>(
    orgId,
    (database) =>
      database
        .select()
        .from(jobs)
        .where(
          and(eq(jobs.orgId, orgId), eq(jobs.clientCompanyId, company.id))
        )
        .orderBy(desc(jobs.jobStart), desc(jobs.createdAt)),
    clientOnlyActor(session.user, company.id)
  );
  return rows.map((job) => forPortal(job, false));
}

export async function getPortalJob(
  orgId: string,
  jobId: string
): Promise<PortalJob | null> {
  const { session, company } = await requirePortalClient();
  if (session.user.orgId !== orgId) throw new Error("Forbidden");

  const rows = await withOrgQuery<Job[]>(
    orgId,
    (database) =>
      database
        .select()
        .from(jobs)
        .where(
          and(
            eq(jobs.id, jobId),
            eq(jobs.orgId, orgId),
            eq(jobs.clientCompanyId, company.id)
          )
        )
        .limit(1),
    clientOnlyActor(session.user, company.id)
  );
  const job = rows[0];
  if (!job) return null;
  return forPortal(job, await clientWroteNotes(job));
}

/** Sent in by this company's own contact, not made by the team. */
async function sentByClient(job: Job): Promise<boolean> {
  if (!job.createdBy) return false;
  // Plain client: the restricted role has no access to client_users.
  const senders = await db!
    .select({ id: clientUsers.id })
    .from(clientUsers)
    .where(
      and(
        eq(clientUsers.orgId, job.orgId),
        eq(clientUsers.clientCompanyId, job.clientCompanyId),
        eq(clientUsers.userId, job.createdBy)
      )
    )
    .limit(1);
  return senders.length > 0;
}

async function clientWroteNotes(job: Job): Promise<boolean> {
  if (!(await sentByClient(job))) return false;
  // Without a client actor: clients cannot read internal activity.
  const edits = await withOrgQuery<{ id: string }[]>(job.orgId, (database) =>
    database
      .select({ id: activityLogs.id })
      .from(activityLogs)
      .where(
        and(
          eq(activityLogs.orgId, job.orgId),
          eq(activityLogs.jobId, job.id),
          staffMayHaveWrittenNotes()
        )
      )
      .limit(1)
  );
  return edits.length === 0;
}

/**
 * A draft this company sent in, which nobody has accepted, denied or tied to a
 * quote. Drafts the team made themselves stay theirs to edit.
 */
async function isEditableRequest(job: Job): Promise<boolean> {
  if (job.status !== "draft" || job.quoteId) return false;
  return sentByClient(job);
}

/** Whether to offer editing. `updateJobRequest` checks again when saving. */
export async function canEditJobRequest(
  orgId: string,
  jobId: string
): Promise<boolean> {
  const job = await getPortalJob(orgId, jobId);
  return job ? isEditableRequest(job) : false;
}

/** Client job request → draft. The client can edit it until it is accepted (D4). */
export async function requestJob(formData: FormData) {
  const { session, company } = await requirePortalClient();

  const name = (formData.get("name") as string)?.trim();
  if (!name) throw new Error("Name is required");

  const clientPocName =
    (formData.get("clientPocName") as string)?.trim() || null;
  const clientPocPhone =
    (formData.get("clientPocPhone") as string)?.trim() || null;
  const notes = (formData.get("notes") as string)?.trim() || null;

  const id = randomUUID();
  const timeZone = await getOrgTimeZone(session.user.orgId);

  await withOrgQueries(
    session.user.orgId,
    (database) => [
    database.insert(jobs).values({
      id,
      orgId: session.user.orgId,
      clientCompanyId: company.id,
      name,
      status: "draft",
      clientPocName,
      clientPocPhone,
      notes,
      jobStart: parseOptionalDate(formData.get("jobStart"), timeZone),
      jobEnd: parseOptionalDate(formData.get("jobEnd"), timeZone),
      loadInStart: parseOptionalDate(formData.get("loadInStart"), timeZone),
      loadInEnd: parseOptionalDate(formData.get("loadInEnd"), timeZone),
      loadOutStart: parseOptionalDate(formData.get("loadOutStart"), timeZone),
      loadOutEnd: parseOptionalDate(formData.get("loadOutEnd"), timeZone),
      createdBy: session.user.id,
      updatedAt: new Date(),
    }),
    activityLogInsert(database, {
      orgId: session.user.orgId,
      userId: session.user.id,
      jobId: id,
      action: `Submitted job request "${name}"`,
      entityType: "job",
      entityId: id,
      isClientVisible: true,
      metadata: { status: "draft", clientCompanyId: company.id },
    }),
  ],
    clientOnlyActor(session.user, company.id)
  );

  revalidatePath("/portal/jobs");
  revalidatePath("/dashboard/jobs");
  void notifyManagers({
    orgId: session.user.orgId,
    orgName: session.user.orgName ?? "Operations",
    orgSlug: session.user.orgSlug,
    subject: `New job request · ${name}`,
    headline: "Client submitted a job request",
    body: `${company.name} requested "${name}". Review it in Notifications or Jobs.`,
    path: `/dashboard/jobs/${id}`,
  }).catch((err) => console.error("[email]", err));
  redirect(`/portal/jobs/${id}`);
}

const REQUEST_TEXT_FIELDS = [
  ["name", "job name"],
  ["clientPocName", "on-site contact name"],
  ["clientPocPhone", "on-site contact phone"],
  ["notes", "details"],
] as const;
const REQUEST_DATE_FIELDS = [
  ["jobStart", "job start"],
  ["jobEnd", "job end"],
] as const;

const REQUEST_MOVED_ON =
  "This request can’t be edited because it was changed or answered. Copy anything you need, then reload the page.";

/** Client edits their own request while it is still a draft (D4). */
export async function updateJobRequest(
  formData: FormData
): Promise<{ error: string } | void> {
  const { session, company } = await requirePortalClient();
  const { orgId } = session.user;
  const id = String(formData.get("id") ?? "");
  const openedAt = new Date(String(formData.get("openedAt") ?? ""));
  if (!id || Number.isNaN(openedAt.getTime())) throw new Error("Missing job");

  const job = await getPortalJob(orgId, id);
  if (!job) throw new Error("Job not found");
  if (!(await isEditableRequest(job))) return { error: REQUEST_MOVED_ON };

  const timeZone = await getOrgTimeZone(orgId);
  const set: Partial<typeof jobs.$inferInsert> = {};
  const changed: string[] = [];

  // The team wrote notes after this form was opened with the client's own.
  if (!job.clientOwnsNotes && formData.has("notes")) {
    return { error: REQUEST_MOVED_ON };
  }
  for (const [field, label] of REQUEST_TEXT_FIELDS) {
    if (field === "notes" && !job.clientOwnsNotes) continue;
    const value = String(formData.get(field) ?? "").trim() || null;
    if (value === job[field]) continue;
    if (field === "name") {
      if (!value) return { error: "Enter a job name." };
      set.name = value;
    } else {
      set[field] = value;
    }
    changed.push(label);
  }
  for (const [field, label] of REQUEST_DATE_FIELDS) {
    const value = String(formData.get(field) ?? "").trim();
    // Compare what the form showed, so untouched times keep their seconds.
    if (value === toDateTimeLocalValue(job[field], timeZone)) continue;
    set[field] = parseOptionalDate(value, timeZone);
    changed.push(label);
  }

  const start = set.jobStart === undefined ? job.jobStart : set.jobStart;
  const end = set.jobEnd === undefined ? job.jobEnd : set.jobEnd;
  if (start && end && end <= start) {
    return { error: "Job end must be after job start." };
  }
  if (changed.length === 0) return;

  const name = set.name ?? job.name;
  const savedAt = new Date();
  // One statement decides: a manager accepting at the same moment, or anyone
  // saving since this page was opened, makes it match nothing.
  const [saved] = (await withOrgQueries(
    orgId,
    (database) => [
      database
        .update(jobs)
        .set({ ...set, updatedAt: savedAt })
        .where(
          and(
            eq(jobs.id, id),
            eq(jobs.orgId, orgId),
            eq(jobs.clientCompanyId, company.id),
            eq(jobs.status, "draft"),
            isNull(jobs.quoteId),
            sql`date_trunc('milliseconds', ${jobs.updatedAt}) = ${openedAt.toISOString()}::timestamptz`
          )
        )
        .returning({ id: jobs.id }),
      activityLogInsertIf(
        database,
        {
          orgId,
          userId: session.user.id,
          jobId: id,
          action: `Edited job request "${name}"`,
          entityType: "job",
          entityId: id,
          isClientVisible: true,
          metadata: { changed },
        },
        sql`EXISTS (
          SELECT 1 FROM jobs
          WHERE id = ${id}::uuid AND updated_at = ${savedAt.toISOString()}::timestamptz
        )`
      ),
    ],
    clientOnlyActor(session.user, company.id)
  )) as [{ id: string }[]];

  if (saved.length === 0) return { error: REQUEST_MOVED_ON };

  revalidatePath("/portal/jobs");
  revalidatePath(`/portal/jobs/${id}`);
  revalidatePath("/dashboard", "layout");
  after(() =>
    notifyManagers({
      orgId,
      orgName: session.user.orgName ?? "Operations",
      orgSlug: session.user.orgSlug,
      subject: `Job request changed · ${name}`,
      headline: "Client changed a job request",
      body: `${company.name} changed "${name}": ${changed.join(", ")}. Check it before you accept.`,
      path: `/dashboard/jobs/${id}`,
      exceptUserId: session.user.id,
    }).catch((err) => console.error("[email]", err))
  );
}
