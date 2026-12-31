"use server";

import { randomUUID } from "crypto";
import { and, asc, desc, eq, or, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { activityLogInsert } from "@/lib/activity/log";
import { notifyClientCompanyUsers, notifyUser } from "@/lib/email/notify";
import { canManageJobs } from "@/lib/auth/permissions";
import { db, withOrgQueries, withOrgQuery } from "@/lib/db";
import { activateJobHoldingLocks, saveJobFields } from "@/lib/jobs/activation";
import { maybePromoteJobToReady } from "@/lib/jobs/auto-ready";
import {
  activityLogs,
  clientCompanies,
  JOB_STATUSES,
  jobAssignments,
  jobFleetAssignments,
  jobInventoryLines,
  jobLocations,
  jobs,
  orgMemberships,
  users,
  type ClientCompany,
  type Job,
  type JobFleetAssignment,
  type JobInventoryLine,
  type JobLocation,
  type JobStatus,
} from "@/lib/db/schema";
import { staffJobEditAction } from "@/lib/jobs/portal-notes";
import { requireSession } from "@/lib/org/context";
import { getOrgTimeZone } from "@/lib/org/time-zone";
import {
  buildDuplicatedJobInsert,
  mapDuplicatedFleetAssignments,
  mapDuplicatedInventoryLines,
  mapDuplicatedLocations,
} from "@/lib/jobs/duplicate";
import { cancelLiveJob } from "@/lib/jobs/cancel";
import { deleteJobRecord } from "@/lib/jobs/delete";
import { assertStatusEditAllowed } from "@/lib/jobs/status";
import { UnitsOutError } from "@/lib/jobs/units-out";
import { jobRequirementsFromForm } from "@/lib/jobs/requirements";
import { parseDateTimeLocal } from "@/lib/time/zone";
import { displayEmailForUi } from "@/lib/demo/display-email";

async function requireJobsAccess() {
  const session = await requireSession();
  if (!canManageJobs(session.user)) throw new Error("Forbidden");
  if (!db) throw new Error("Database not configured");
  return session;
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

function parseStatus(raw: FormDataEntryValue | null): JobStatus {
  const value = String(raw ?? "");
  if (!(JOB_STATUSES as readonly string[]).includes(value)) {
    throw new Error("Invalid status");
  }
  return value as JobStatus;
}

function jobFieldsFromForm(formData: FormData, timeZone: string) {
  const name = (formData.get("name") as string)?.trim();
  const clientCompanyId = formData.get("clientCompanyId") as string;
  const status = parseStatus(formData.get("status"));
  const clientPocName =
    (formData.get("clientPocName") as string)?.trim() || null;
  const clientPocPhone =
    (formData.get("clientPocPhone") as string)?.trim() || null;
  const notes = (formData.get("notes") as string)?.trim() || null;
  const jobLeadRaw = String(formData.get("jobLeadUserId") ?? "").trim();
  const jobLeadUserId = jobLeadRaw.length > 0 ? jobLeadRaw : null;

  if (!name) throw new Error("Name is required");
  if (!clientCompanyId) throw new Error("Client company is required");

  return {
    name,
    clientCompanyId,
    status,
    clientPocName,
    clientPocPhone,
    notes,
    jobLeadUserId,
    jobStart: parseOptionalDate(formData.get("jobStart"), timeZone),
    jobEnd: parseOptionalDate(formData.get("jobEnd"), timeZone),
    loadInStart: parseOptionalDate(formData.get("loadInStart"), timeZone),
    loadInEnd: parseOptionalDate(formData.get("loadInEnd"), timeZone),
    loadOutStart: parseOptionalDate(formData.get("loadOutStart"), timeZone),
    loadOutEnd: parseOptionalDate(formData.get("loadOutEnd"), timeZone),
  };
}

export async function listJobClientCompanies(
  orgId: string
): Promise<ClientCompany[]> {
  const session = await requireJobsAccess();
  if (session.user.orgId !== orgId) throw new Error("Forbidden");
  return withOrgQuery<ClientCompany[]>(orgId, (database) =>
    database
      .select()
      .from(clientCompanies)
      .where(eq(clientCompanies.orgId, orgId))
      .orderBy(asc(clientCompanies.name))
  );
}

export async function listJobs(orgId: string): Promise<Job[]> {
  const session = await requireJobsAccess();
  if (session.user.orgId !== orgId) throw new Error("Forbidden");
  return withOrgQuery<Job[]>(orgId, (database) =>
    database
      .select()
      .from(jobs)
      .where(eq(jobs.orgId, orgId))
      .orderBy(desc(jobs.createdAt))
  );
}

export async function listJobLeadCandidates(orgId: string): Promise<
  { userId: string; label: string }[]
> {
  const session = await requireJobsAccess();
  if (session.user.orgId !== orgId) throw new Error("Forbidden");
  if (!db) return [];

  const rows = await db
    .select({
      userId: users.id,
      firstName: users.firstName,
      lastName: users.lastName,
      email: users.email,
    })
    .from(orgMemberships)
    .innerJoin(users, eq(orgMemberships.userId, users.id))
    .where(
      and(
        eq(orgMemberships.orgId, orgId),
        or(
          eq(orgMemberships.isStaff, true),
          eq(orgMemberships.isManager, true)
        )
      )
    )
    .orderBy(asc(users.lastName), asc(users.firstName), asc(users.email));

  return rows.map((r) => {
    const name = [r.firstName, r.lastName].filter(Boolean).join(" ").trim();
    return { userId: r.userId, label: name || displayEmailForUi(r.email) };
  });
}

export async function getJob(orgId: string, jobId: string): Promise<Job | null> {
  const session = await requireJobsAccess();
  if (session.user.orgId !== orgId) throw new Error("Forbidden");
  const rows = await withOrgQuery<Job[]>(orgId, (database) =>
    database
      .select()
      .from(jobs)
      .where(and(eq(jobs.id, jobId), eq(jobs.orgId, orgId)))
      .limit(1)
  );
  return rows[0] ?? null;
}

export async function createJob(formData: FormData) {
  const session = await requireJobsAccess();
  const fields = jobFieldsFromForm(
    formData,
    await getOrgTimeZone(session.user.orgId)
  );
  assertStatusEditAllowed("draft", fields.status);
  const id = randomUUID();

  await withOrgQueries(session.user.orgId, (database) => [
    database.insert(jobs).values({
      id,
      orgId: session.user.orgId,
      createdBy: session.user.id,
      ...fields,
      updatedAt: new Date(),
    }),
    activityLogInsert(database, {
      orgId: session.user.orgId,
      userId: session.user.id,
      jobId: id,
      action: `Created job "${fields.name}"`,
      entityType: "job",
      entityId: id,
      metadata: {
        status: fields.status,
        clientCompanyId: fields.clientCompanyId,
      },
    }),
  ]);

  revalidatePath("/dashboard/jobs");
  redirect(`/dashboard/jobs/${id}`);
}

/** Returns `error` when goods still out block the change. */
export async function updateJob(
  formData: FormData
): Promise<{ error: string } | void> {
  const session = await requireJobsAccess();
  const id = formData.get("id") as string;
  if (!id) throw new Error("Missing job id");

  const fields = jobFieldsFromForm(
    formData,
    await getOrgTimeZone(session.user.orgId)
  );

  const current = await getJob(session.user.orgId, id);
  if (!current) throw new Error("Job not found");
  assertStatusEditAllowed(current.status, fields.status);
  const activity = {
    orgId: session.user.orgId,
    userId: session.user.id,
    jobId: id,
    action: staffJobEditAction(fields.name),
    entityType: "job",
    entityId: id,
    metadata: {
      status: fields.status,
      clientCompanyId: fields.clientCompanyId,
      notesChanged: fields.notes !== current.notes,
    },
  };

  // Re-checks availability, atomically with the write, whenever this edit makes
  // the job start holding locks (status change, or an ended job moved forward).
  try {
    await saveJobFields({
      orgId: session.user.orgId,
      current,
      set: fields,
      activity,
    });
  } catch (error) {
    if (error instanceof UnitsOutError) return { error: error.message };
    throw error;
  }

  if (fields.status === "upcoming") {
    await maybePromoteJobToReady({
      orgId: session.user.orgId,
      jobId: id,
      actorUserId: session.user.id,
    });
  }

  revalidatePath("/dashboard/jobs");
  revalidatePath(`/dashboard/jobs/${id}`);
  redirect(`/dashboard/jobs/${id}?stage=plan`);
}

export async function updateJobRequirements(formData: FormData) {
  const session = await requireJobsAccess();
  const id = formData.get("id") as string;
  if (!id) throw new Error("Missing job id");

  const current = await getJob(session.user.orgId, id);
  if (!current) throw new Error("Job not found");

  const requirements = jobRequirementsFromForm(formData);

  await withOrgQueries(session.user.orgId, (database) => [
    database
      .update(jobs)
      .set({ ...requirements, updatedAt: new Date() })
      .where(and(eq(jobs.id, id), eq(jobs.orgId, session.user.orgId))),
    activityLogInsert(database, {
      orgId: session.user.orgId,
      userId: session.user.id,
      jobId: id,
      action: `Updated requirements for "${current.name}"`,
      entityType: "job",
      entityId: id,
      metadata: {
        coiRequired: requirements.coiRequired,
        coiReceived: requirements.coiReceived,
        deliveryType: requirements.deliveryType,
      },
    }),
  ]);

  revalidatePath(`/dashboard/jobs/${id}`);
  revalidatePath("/portal/jobs");
  revalidatePath(`/portal/jobs/${id}`);
  redirect(`/dashboard/jobs/${id}?stage=plan#job-requirements`);
}

export async function acceptDraftJob(formData: FormData) {
  const session = await requireJobsAccess();
  const id = formData.get("id") as string;
  if (!id) throw new Error("Missing job id");

  const job = await getJob(session.user.orgId, id);
  if (!job) throw new Error("Job not found");
  if (job.status !== "draft") {
    throw new Error("Only draft requests can be accepted");
  }

  await activateJobHoldingLocks({
    orgId: session.user.orgId,
    jobId: id,
    fromStatus: "draft",
    set: { status: "upcoming" },
    activity: {
      orgId: session.user.orgId,
      userId: session.user.id,
      jobId: id,
      action: `Accepted job request "${job.name}"`,
      entityType: "job",
      entityId: id,
      isClientVisible: true,
      metadata: { from: "draft", to: "upcoming" },
    },
  });

  await maybePromoteJobToReady({
    orgId: session.user.orgId,
    jobId: id,
    actorUserId: session.user.id,
  });

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/jobs");
  revalidatePath(`/dashboard/jobs/${id}`);
  revalidatePath("/dashboard/notifications");
  revalidatePath("/portal/jobs");
  revalidatePath(`/portal/jobs/${id}`);
  void notifyClientCompanyUsers({
    orgId: session.user.orgId,
    orgName: session.user.orgName ?? "Operations",
    orgSlug: session.user.orgSlug,
    clientCompanyId: job.clientCompanyId,
    subject: `Job approved · ${job.name}`,
    headline: "Your job request was approved",
    body: `${job.name} is now upcoming. Your team will continue planning load-in and crew.`,
    path: `/portal/jobs/${id}`,
  }).catch((err) => console.error("[email]", err));
  redirect(`/dashboard/jobs/${id}`);
}

export async function denyDraftJob(formData: FormData) {
  const session = await requireJobsAccess();
  const id = formData.get("id") as string;
  if (!id) throw new Error("Missing job id");

  const job = await getJob(session.user.orgId, id);
  if (!job) throw new Error("Job not found");
  if (job.status !== "draft") {
    throw new Error("Only draft requests can be denied");
  }

  await withOrgQueries(session.user.orgId, (database) => [
    database
      .update(jobs)
      .set({ status: "denied", updatedAt: new Date() })
      .where(and(eq(jobs.id, id), eq(jobs.orgId, session.user.orgId))),
    activityLogInsert(database, {
      orgId: session.user.orgId,
      userId: session.user.id,
      jobId: id,
      action: `Denied job request "${job.name}"`,
      entityType: "job",
      entityId: id,
      isClientVisible: true,
      metadata: { from: "draft", to: "denied" },
    }),
  ]);

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/jobs");
  revalidatePath(`/dashboard/jobs/${id}`);
  revalidatePath("/dashboard/notifications");
  revalidatePath("/portal/jobs");
  revalidatePath(`/portal/jobs/${id}`);
  void notifyClientCompanyUsers({
    orgId: session.user.orgId,
    orgName: session.user.orgName ?? "Operations",
    orgSlug: session.user.orgSlug,
    clientCompanyId: job.clientCompanyId,
    subject: `Job update · ${job.name}`,
    headline: "Your job request was not approved",
    body: `${job.name} was declined. Open the portal for status details or submit a revised request.`,
    path: `/portal/jobs/${id}`,
  }).catch((err) => console.error("[email]", err));
  redirect(`/dashboard/jobs/${id}`);
}

/** Cancel an upcoming or ready job, free its stock and vehicles, tell the crew. */
export async function cancelJob(formData: FormData) {
  const session = await requireJobsAccess();
  const { orgId } = session.user;
  const id = formData.get("id") as string;
  if (!id) throw new Error("Missing job id");
  const reason =
    String(formData.get("reason") ?? "").trim().slice(0, 500) || null;

  const job = await getJob(orgId, id);
  if (!job) throw new Error("Job not found");

  await cancelLiveJob({
    orgId,
    jobId: id,
    jobName: job.name,
    fromStatus: job.status,
    actorUserId: session.user.id,
    reason,
  });

  revalidatePath("/dashboard", "layout");
  revalidatePath("/portal/jobs");
  revalidatePath(`/portal/jobs/${id}`);

  const crewNotice = {
    orgId,
    orgName: session.user.orgName ?? "Operations",
    orgSlug: session.user.orgSlug,
    jobId: id,
    jobName: job.name,
    reason,
  };
  after(() =>
    Promise.all([
      notifyCancelledCrew(crewNotice),
      // The reason is written for the crew, so the client isn't sent it.
      notifyClientCompanyUsers({
        orgId,
        orgName: crewNotice.orgName,
        orgSlug: crewNotice.orgSlug,
        clientCompanyId: job.clientCompanyId,
        subject: `Job cancelled · ${job.name}`,
        headline: "This job is cancelled",
        body: `${job.name} was cancelled. If you didn’t expect this, contact ${crewNotice.orgName}.`,
        path: `/portal/jobs/${id}`,
      }),
    ]).catch((err) => console.error("[email]", err))
  );
  redirect(`/dashboard/jobs/${id}`);
}

async function notifyCancelledCrew(args: {
  orgId: string;
  orgName: string;
  orgSlug: string;
  jobId: string;
  jobName: string;
  reason: string | null;
}) {
  const { orgId, jobId, jobName, reason } = args;
  const crew = await withOrgQuery<{ userId: string }[]>(orgId, (database) =>
    database
      .selectDistinct({ userId: jobAssignments.userId })
      .from(jobAssignments)
      .where(
        and(eq(jobAssignments.jobId, jobId), eq(jobAssignments.orgId, orgId))
      )
  );
  await Promise.allSettled(
    crew.map(({ userId }) =>
      notifyUser({
        orgId,
        orgName: args.orgName,
        orgSlug: args.orgSlug,
        userId,
        subject: `Job cancelled · ${jobName}`,
        headline: "This job is cancelled",
        body: `${jobName} was cancelled. You’re no longer needed for it.${reason ? `\nReason: ${reason}` : ""}`,
        path: `/dashboard/my-jobs/${jobId}`,
      })
    )
  );
}

/** When and why a job was cancelled, from its activity entry. */
export async function getJobCancellation(
  orgId: string,
  jobId: string
): Promise<{ cancelledAt: Date; reason: string | null } | null> {
  const session = await requireJobsAccess();
  if (session.user.orgId !== orgId) throw new Error("Forbidden");
  const rows = await withOrgQuery<
    { cancelledAt: Date; reason: string | null }[]
  >(orgId, (database) =>
    database
      .select({
        cancelledAt: activityLogs.createdAt,
        reason: sql<string | null>`${activityLogs.metadata}->>'reason'`,
      })
      .from(activityLogs)
      .where(
        and(
          eq(activityLogs.orgId, orgId),
          eq(activityLogs.jobId, jobId),
          sql`${activityLogs.metadata}->>'to' = 'cancelled'`
        )
      )
      .orderBy(desc(activityLogs.createdAt))
      .limit(1)
  );
  return rows[0] ?? null;
}

function parseRequiredDateTime(
  raw: FormDataEntryValue | null,
  label: string,
  timeZone: string
) {
  const value = String(raw ?? "").trim();
  if (!value) throw new Error(`${label} is required`);
  const d = parseDateTimeLocal(value, timeZone);
  if (!d) throw new Error(`Invalid ${label.toLowerCase()}`);
  return d;
}

export async function duplicateJob(formData: FormData) {
  const session = await requireJobsAccess();
  const sourceJobId = String(formData.get("sourceJobId") ?? "").trim();
  if (!sourceJobId) throw new Error("Missing source job id");
  const timeZone = await getOrgTimeZone(session.user.orgId);

  const windows = {
    loadInStart: parseRequiredDateTime(formData.get("loadInStart"), "Load-in start", timeZone),
    loadInEnd: parseRequiredDateTime(formData.get("loadInEnd"), "Load-in end", timeZone),
    loadOutStart: parseRequiredDateTime(
      formData.get("loadOutStart"),
      "Load-out start", timeZone),
    loadOutEnd: parseRequiredDateTime(formData.get("loadOutEnd"), "Load-out end", timeZone),
  };

  if (windows.loadInEnd < windows.loadInStart) {
    throw new Error("Load-in end must be after load-in start");
  }
  if (windows.loadOutEnd < windows.loadOutStart) {
    throw new Error("Load-out end must be after load-out start");
  }

  const source = await getJob(session.user.orgId, sourceJobId);
  if (!source) throw new Error("Job not found");

  const orgId = session.user.orgId;
  const newJobId = randomUUID();

  const [locations, inventoryLines, fleetRows] = await Promise.all([
    withOrgQuery<JobLocation[]>(orgId, (database) =>
      database
        .select()
        .from(jobLocations)
        .where(
          and(eq(jobLocations.jobId, sourceJobId), eq(jobLocations.orgId, orgId))
        )
    ),
    withOrgQuery<JobInventoryLine[]>(orgId, (database) =>
      database
        .select()
        .from(jobInventoryLines)
        .where(
          and(
            eq(jobInventoryLines.jobId, sourceJobId),
            eq(jobInventoryLines.orgId, orgId)
          )
        )
    ),
    withOrgQuery<JobFleetAssignment[]>(orgId, (database) =>
      database
        .select()
        .from(jobFleetAssignments)
        .where(
          and(
            eq(jobFleetAssignments.jobId, sourceJobId),
            eq(jobFleetAssignments.orgId, orgId)
          )
        )
    ),
  ]);

  const jobRow = buildDuplicatedJobInsert({
    source,
    newJobId,
    orgId,
    createdBy: session.user.id,
    windows,
  });
  const locationRows = mapDuplicatedLocations(
    locations,
    newJobId,
    orgId,
    () => randomUUID()
  );
  const inventoryRows = mapDuplicatedInventoryLines(
    inventoryLines,
    newJobId,
    orgId,
    () => randomUUID()
  );
  const fleetCopy = mapDuplicatedFleetAssignments(fleetRows, newJobId, orgId);

  const duplicateActivity = {
    orgId,
    userId: session.user.id,
    jobId: newJobId,
    action: `Duplicated job from "${source.name}"`,
    entityType: "job",
    entityId: newJobId,
    metadata: {
      sourceJobId: source.id,
      sourceJobName: source.name,
      sourceJobStatus: source.status,
    },
  };

  await withOrgQueries(orgId, (database) => {
    return [
      database.insert(jobs).values(jobRow),
      activityLogInsert(database, duplicateActivity),
      ...(locationRows.length > 0
        ? [database.insert(jobLocations).values(locationRows)]
        : []),
      ...(inventoryRows.length > 0
        ? [database.insert(jobInventoryLines).values(inventoryRows)]
        : []),
      ...(fleetCopy.length > 0
        ? [database.insert(jobFleetAssignments).values(fleetCopy)]
        : []),
    ] as [BatchItem<"pg">, ...BatchItem<"pg">[]];
  });

  revalidatePath("/dashboard/jobs");
  revalidatePath(`/dashboard/jobs/${sourceJobId}`);
  redirect(`/dashboard/jobs/${newJobId}`);
}

/** Returns `error` when goods still out block the delete. */
export async function deleteJob(
  formData: FormData
): Promise<{ error: string } | void> {
  const session = await requireJobsAccess();
  const { orgId } = session.user;
  const id = formData.get("id") as string;
  if (!id) throw new Error("Missing job id");
  const job = await getJob(orgId, id);
  if (!job) throw new Error("Job not found");

  try {
    await deleteJobRecord({
      orgId,
      jobId: id,
      jobName: job.name,
      actorUserId: session.user.id,
    });
  } catch (error) {
    if (error instanceof UnitsOutError) return { error: error.message };
    throw error;
  }

  revalidatePath("/dashboard/jobs");
  redirect("/dashboard/jobs");
}
