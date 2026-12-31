import { sql, type SQL } from "drizzle-orm";
import { activityLogs, type Job } from "@/lib/db/schema";

/** Activity action for a staff edit of a job. Matched below, so keep them together. */
export function staffJobEditAction(name: string): string {
  return `${STAFF_JOB_EDIT_PREFIX}"${name}"`;
}
const STAFF_JOB_EDIT_PREFIX = "Updated job ";

/**
 * Matches staff edits that may have written to `jobs.notes`. Edits logged before
 * `notesChanged` existed count too: when unsure, the notes stay internal.
 */
export function staffMayHaveWrittenNotes(): SQL {
  return sql`starts_with(${activityLogs.action}, ${STAFF_JOB_EDIT_PREFIX}) AND ${activityLogs.metadata} ->> 'notesChanged' IS DISTINCT FROM 'false'`;
}

export type PortalJob = Job & {
  /** The notes are the client's own words. Otherwise `notes` is always null. */
  clientOwnsNotes: boolean;
};

/**
 * `jobs.notes` holds both a client's request details and the team's internal
 * notes. Strip what clients must not see before a job leaves the server.
 */
export function forPortal(job: Job, clientOwnsNotes: boolean): PortalJob {
  return {
    ...job,
    notes: clientOwnsNotes ? job.notes : null,
    venueLogisticsNotes: null,
    clientOwnsNotes,
  };
}
