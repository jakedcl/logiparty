"use server";

import { randomUUID } from "crypto";
import { and, desc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { activityLogInsert } from "@/lib/activity/log";
import { notifyManagers } from "@/lib/email/notify";
import { canAccessClientPortal } from "@/lib/auth/permissions";
import { clientOnlyActor, db, withOrgQueries, withOrgQuery } from "@/lib/db";
import { jobs, type Job } from "@/lib/db/schema";
import { getSessionClientCompany, requireSession } from "@/lib/org/context";
import { getOrgTimeZone } from "@/lib/org/time-zone";
import { parseDateTimeLocal } from "@/lib/time/zone";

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

export async function listPortalJobs(orgId: string): Promise<Job[]> {
  const { session, company } = await requirePortalClient();
  if (session.user.orgId !== orgId) throw new Error("Forbidden");

  return withOrgQuery<Job[]>(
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
}

export async function getPortalJob(
  orgId: string,
  jobId: string
): Promise<Job | null> {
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
  return rows[0] ?? null;
}

/** Client job request → draft. Clients cannot edit after submit (D4). */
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
