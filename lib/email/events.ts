import { and, asc, eq, gte } from "drizzle-orm";
import type { Session } from "next-auth";
import { canManageJobs } from "@/lib/auth/permissions";
import { withOrgQuery } from "@/lib/db";
import { documents } from "@/lib/db/schema";
import {
  notifyClientCompanyUsers,
  notifyManagers,
  notifyUser,
} from "@/lib/email/notify";
import { formatJobDateRange } from "@/lib/format/date";

/** The signed-in person who did it. They are never emailed about it. */
type Actor = Session["user"];

/** Files from one person on one job within this window share one email. */
const UPLOAD_BURST_MS = 10 * 60 * 1000;

function sender(actor: Actor) {
  return {
    orgId: actor.orgId,
    orgName: actor.orgName ?? "Operations",
    orgSlug: actor.orgSlug,
    exceptUserId: actor.id,
  };
}

function nameOf(actor: Actor): string {
  return actor.name?.trim() || actor.email;
}

/** Typed text as one short line, safe for a subject. The template escapes HTML. */
function line(text: string, max = 80): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

export async function emailClientNote(params: {
  actor: Actor;
  companyName: string;
  subject: string | null;
  body: string;
}) {
  const { actor, body } = params;
  const company = line(params.companyName);
  const title = params.subject ? `“${line(params.subject)}”\n\n` : "";
  const text = body.length > 1000 ? `${body.slice(0, 999)}…` : body;
  await notifyManagers({
    ...sender(actor),
    subject: `New note · ${company}`,
    headline: `${company} sent a note`,
    body: `From ${line(nameOf(actor))}\n\n${title}${text}`,
    path: "/dashboard/notifications",
  });
}

/** True when this upload opens a burst. Later files are covered by its link. */
async function isFirstOfBurst(
  actor: Actor,
  jobId: string,
  documentId: string
): Promise<boolean> {
  const recent = await withOrgQuery<{ id: string }[]>(actor.orgId, (database) =>
    database
      .select({ id: documents.id })
      .from(documents)
      .where(
        and(
          eq(documents.orgId, actor.orgId),
          eq(documents.jobId, jobId),
          eq(documents.uploadedBy, actor.id),
          gte(documents.createdAt, new Date(Date.now() - UPLOAD_BURST_MS))
        )
      )
      .orderBy(asc(documents.createdAt), asc(documents.id))
      .limit(1)
  );
  return recent[0]?.id === documentId;
}

/**
 * Clients see every document on their own jobs, so a manager's upload goes to
 * that company's contacts. Client and crew uploads go to managers.
 */
export async function emailDocumentUploaded(params: {
  actor: Actor;
  job: { id: string; name: string; clientCompanyId: string };
  documentId: string;
  fileName: string;
}) {
  const { actor, job } = params;
  if (!(await isFirstOfBurst(actor, job.id, params.documentId))) return;

  const jobName = line(job.name);
  const file = line(params.fileName, 120);
  const more = "Any other files added in the next few minutes are there too.";

  if (canManageJobs(actor)) {
    await notifyClientCompanyUsers({
      ...sender(actor),
      clientCompanyId: job.clientCompanyId,
      subject: `New document · ${jobName}`,
      headline: "A document was shared with you",
      body: `“${file}” was added to ${jobName}. ${more}`,
      path: `/portal/jobs/${job.id}`,
    });
    return;
  }

  await notifyManagers({
    ...sender(actor),
    subject: `New document · ${jobName}`,
    headline: actor.isClient
      ? "A client uploaded a document"
      : "Crew uploaded a document",
    body: `${line(nameOf(actor))} added “${file}” to ${jobName}. ${more}`,
    path: `/dashboard/jobs/${job.id}`,
  });
}

export async function emailTimeOffRequest(params: {
  actor: Actor;
  startTime: Date;
  endTime: Date;
  timeZone: string;
  reason: string | null;
}) {
  const name = line(nameOf(params.actor));
  const when = formatJobDateRange(
    params.startTime,
    params.endTime,
    params.timeZone
  );
  await notifyManagers({
    ...sender(params.actor),
    subject: `Time-off request · ${name}`,
    headline: "Time-off request to review",
    body: `${name} asked for time off: ${when}.${
      params.reason ? `\n\nReason: ${line(params.reason, 500)}` : ""
    }`,
    path: "/dashboard/settings/time-off",
  });
}

export async function emailTimeOffDecision(params: {
  actor: Actor;
  requesterId: string;
  approved: boolean;
  startTime: Date;
  endTime: Date;
  timeZone: string;
}) {
  // A manager who is also crew can review their own request.
  if (params.requesterId === params.actor.id) return;
  const decision = params.approved ? "approved" : "denied";
  const when = formatJobDateRange(
    params.startTime,
    params.endTime,
    params.timeZone
  );
  await notifyUser({
    ...sender(params.actor),
    userId: params.requesterId,
    subject: `Time off ${decision}`,
    headline: `Your time off was ${decision}`,
    body: `Your request for ${when} was ${decision}.`,
    path: "/dashboard/settings/time-off",
  });
}
