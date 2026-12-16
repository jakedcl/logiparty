import type { UploaderRole } from "@/lib/db/schema";
import {
  canManageJobs,
  isClientUser,
  isStaffMember,
  type SessionMembership,
} from "@/lib/auth/permissions";

/**
 * Postgres `uploader_role` enum is only `manager` | `client` (no migration to add
 * `staff`). Field uploads from crew use `manager` in the row; UI labels use
 * activity log metadata (`staffFieldUpload`), not `users` or `org_memberships`.
 */
export function staffJobDocumentUploaderRole(): UploaderRole {
  return "manager";
}

/** Managers, clients, or staff assigned to the job may upload job documents. */
export function canUploadJobDocuments(
  m: SessionMembership,
  isAssignedToJob: boolean
): boolean {
  if (canManageJobs(m) || isClientUser(m)) return true;
  return isStaffMember(m) && isAssignedToJob;
}

export function canDeleteJobDocument(
  m: SessionMembership,
  doc: { uploadedBy: string; uploaderRole: UploaderRole },
  currentUserId: string
): boolean {
  if (canManageJobs(m)) return true;
  if (isClientUser(m)) return doc.uploadedBy === currentUserId;
  if (isStaffMember(m)) {
    if (doc.uploaderRole === "client") return false;
    return doc.uploadedBy === currentUserId;
  }
  return false;
}