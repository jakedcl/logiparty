"use server";

import { randomUUID } from "crypto";
import { and, asc, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { activityLogInsert } from "@/lib/activity/log";
import { activityLogs } from "@/lib/db/schema";
import {
  canDeleteJobDocument,
  canUploadJobDocuments,
  staffJobDocumentUploaderRole,
} from "@/lib/auth/document-permissions";
import {
  canAccessClientPortal,
  canDeleteDocuments,
  canManageJobs,
  canViewMyJobs,
  isStaffMember,
} from "@/lib/auth/permissions";
import { clientOnlyActor, db, withOrgQueries, withOrgQuery } from "@/lib/db";
import {
  documents,
  jobAssignments,
  jobs,
  type Document,
  type UploaderRole,
} from "@/lib/db/schema";
import { emailDocumentUploaded } from "@/lib/email/events";
import { emailAfterResponse } from "@/lib/email/notify";
import { getSessionClientCompany, requireSession } from "@/lib/org/context";
import {
  assertAllowedUpload,
  deleteJobObject,
  putJobObject,
} from "@/lib/storage/r2";
import { readFormFile } from "@/lib/storage/direct-upload";
import { UploadRejectedError } from "@/lib/storage/upload-check";
import { resolveObjectDownloadUrl } from "@/lib/storage/resolve-object-url";

export type JobDocumentView = Document & {
  downloadUrl: string | null;
  /** Human label: staff | manager | client. */
  uploaderLabel: string;
};

function uploaderLabelForDocument(
  doc: Document,
  staffFieldUpload: boolean
): string {
  if (staffFieldUpload) return "staff";
  return doc.uploaderRole;
}

async function isStaffAssignedToJob(
  orgId: string,
  jobId: string,
  userId: string
): Promise<boolean> {
  const rows = await withOrgQuery<{ id: string }[]>(orgId, (database) =>
    database
      .select({ id: jobAssignments.id })
      .from(jobAssignments)
      .where(
        and(
          eq(jobAssignments.orgId, orgId),
          eq(jobAssignments.jobId, jobId),
          eq(jobAssignments.userId, userId)
        )
      )
      .limit(1)
  );
  return Boolean(rows[0]);
}

async function assertCanAccessJob(orgId: string, jobId: string) {
  const session = await requireSession();
  if (session.user.orgId !== orgId) throw new Error("Forbidden");
  if (!db) throw new Error("Database not configured");

  const company = canAccessClientPortal(session.user)
    ? await getSessionClientCompany(session)
    : null;
  const actor = company
    ? clientOnlyActor(session.user, company.id)
    : undefined;

  const jobRows = await withOrgQuery<(typeof jobs.$inferSelect)[]>(
    orgId,
    (database) =>
      database
        .select()
        .from(jobs)
        .where(and(eq(jobs.id, jobId), eq(jobs.orgId, orgId)))
        .limit(1),
    actor
  );
  const job = jobRows[0];
  if (!job) throw new Error("Job not found");

  if (canManageJobs(session.user)) {
    return { session, job, actor: undefined, isAssigned: true };
  }

  if (canAccessClientPortal(session.user)) {
    if (!company || company.id !== job.clientCompanyId) {
      throw new Error("Forbidden");
    }
    return { session, job, actor, isAssigned: false };
  }

  if (canViewMyJobs(session.user)) {
    const assigned = await isStaffAssignedToJob(
      orgId,
      jobId,
      session.user.id
    );
    if (!assigned) throw new Error("Forbidden");
    return { session, job, actor: undefined, isAssigned: true };
  }

  throw new Error("Forbidden");
}

export async function listJobDocuments(
  orgId: string,
  jobId: string
): Promise<JobDocumentView[]> {
  const { actor } = await assertCanAccessJob(orgId, jobId);

  const rows = await withOrgQuery<Document[]>(
    orgId,
    (database) =>
      database
        .select()
        .from(documents)
        .where(and(eq(documents.jobId, jobId), eq(documents.orgId, orgId)))
        .orderBy(asc(documents.createdAt)),
    actor
  );

  const docIds = rows.map((d) => d.id);
  const staffUploadByDocId = new Set<string>();
  if (docIds.length > 0) {
    const uploadLogs = await withOrgQuery<
      { entityId: string | null; metadata: Record<string, unknown> | null }[]
    >(
      orgId,
      (database) =>
        database
          .select({
            entityId: activityLogs.entityId,
            metadata: activityLogs.metadata,
          })
          .from(activityLogs)
          .where(
            and(
              eq(activityLogs.orgId, orgId),
              eq(activityLogs.jobId, jobId),
              eq(activityLogs.entityType, "document"),
              inArray(activityLogs.entityId, docIds)
            )
          ),
      actor
    );
    for (const log of uploadLogs) {
      if (
        log.entityId &&
        log.metadata?.staffFieldUpload === true
      ) {
        staffUploadByDocId.add(log.entityId);
      }
    }
  }

  return Promise.all(
    rows.map(async (doc) => {
      let downloadUrl: string | null = null;
      downloadUrl = await resolveObjectDownloadUrl(doc.storageKey);
      const uploaderLabel = uploaderLabelForDocument(
        doc,
        staffUploadByDocId.has(doc.id)
      );
      return { ...doc, downloadUrl, uploaderLabel };
    })
  );
}

/** Returns `error` for a file the user can swap; anything else throws. */
export async function uploadJobDocument(
  formData: FormData
): Promise<{ error: string } | void> {
  const session = await requireSession();
  const jobId = formData.get("jobId") as string;
  if (!jobId) throw new Error("Missing job id");

  const { job, actor, isAssigned } = await assertCanAccessJob(
    session.user.orgId,
    jobId
  );

  if (!canUploadJobDocuments(session.user, isAssigned)) {
    throw new Error("Forbidden");
  }

  let uploaderRole: UploaderRole;
  if (canManageJobs(session.user)) {
    uploaderRole = "manager";
  } else if (canAccessClientPortal(session.user)) {
    uploaderRole = "client";
  } else if (isStaffMember(session.user)) {
    uploaderRole = staffJobDocumentUploaderRole();
  } else {
    throw new Error("Forbidden");
  }

  const id = randomUUID();
  let file: File;
  let stored: Awaited<ReturnType<typeof putJobObject>>;
  try {
    const chosen = await readFormFile(formData, "file", session.user);
    if (!chosen) return { error: "Choose a file to upload" };
    file = chosen;
    assertAllowedUpload(file);
    stored = await putJobObject({
      orgId: session.user.orgId,
      jobId,
      documentId: id,
      file,
    });
  } catch (error) {
    if (error instanceof UploadRejectedError) return { error: error.message };
    throw error;
  }

  await withOrgQueries(session.user.orgId, (database) => [
    database.insert(documents).values({
      id,
      orgId: session.user.orgId,
      jobId,
      uploadedBy: session.user.id,
      uploaderRole,
      fileName: file.name.slice(0, 200),
      storageKey: stored.storageKey,
      fileSizeBytes: stored.size,
      mimeType: stored.mimeType,
    }),
    activityLogInsert(database, {
      orgId: session.user.orgId,
      userId: session.user.id,
      jobId,
      action: `Uploaded document "${file.name}"`,
      entityType: "document",
      entityId: id,
      isClientVisible: true,
      metadata: {
        fileName: file.name,
        uploaderRole,
        staffFieldUpload: isStaffMember(session.user) && !canManageJobs(session.user),
        clientCompanyId: job.clientCompanyId,
      },
    }),
  ],
    actor
  );

  emailAfterResponse(() =>
    emailDocumentUploaded({
      actor: session.user,
      job,
      documentId: id,
      fileName: file.name.slice(0, 200),
    })
  );

  revalidatePath(`/dashboard/jobs/${jobId}`);
  revalidatePath(`/dashboard/my-jobs/${jobId}`);
  revalidatePath(`/portal/jobs/${jobId}`);
}

export async function deleteJobDocument(formData: FormData) {
  const session = await requireSession();
  if (!canDeleteDocuments(session.user)) throw new Error("Forbidden");

  const jobId = formData.get("jobId") as string;
  const id = formData.get("id") as string;
  if (!jobId || !id) throw new Error("Missing document id");

  const { actor } = await assertCanAccessJob(session.user.orgId, jobId);

  const rows = await withOrgQuery<Document[]>(
    session.user.orgId,
    (database) =>
      database
        .select()
        .from(documents)
        .where(
          and(
            eq(documents.id, id),
            eq(documents.jobId, jobId),
            eq(documents.orgId, session.user.orgId)
          )
        )
        .limit(1),
    actor
  );
  const doc = rows[0];
  if (!doc) throw new Error("Document not found");

  if (
    !canDeleteJobDocument(session.user, doc, session.user.id)
  ) {
    throw new Error("You can only delete documents you uploaded");
  }

  try {
    await deleteJobObject(doc.storageKey);
  } catch {
    // Still remove DB row if object already gone
  }

  await withOrgQueries(session.user.orgId, (database) => [
    database
      .delete(documents)
      .where(
        and(
          eq(documents.id, id),
          eq(documents.jobId, jobId),
          eq(documents.orgId, session.user.orgId)
        )
      ),
    activityLogInsert(database, {
      orgId: session.user.orgId,
      userId: session.user.id,
      jobId,
      action: `Deleted document "${doc.fileName}"`,
      entityType: "document",
      entityId: id,
      isClientVisible: true,
      metadata: { fileName: doc.fileName },
    }),
  ],
    actor
  );

  revalidatePath(`/dashboard/jobs/${jobId}`);
  revalidatePath(`/dashboard/my-jobs/${jobId}`);
  revalidatePath(`/portal/jobs/${jobId}`);
}