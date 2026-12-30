import { inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import { jobs } from "@/lib/db/schema";
import { LOCKING_JOB_STATUSES } from "@/lib/jobs/status";

export { LOCKING_JOB_STATUSES };

/**
 * Conditions for an active lock on a joined `jobs` row:
 * status upcoming/ready AND (load_out_end is null OR load_out_end >= now).
 *
 * Locks release when the job leaves upcoming/ready (completed, cancelled, back to draft), or when `load_out_end` is in the past.
 */
export function lockActiveConditions(now: Date): SQL[] {
  return [
    inArray(jobs.status, LOCKING_JOB_STATUSES),
    or(isNull(jobs.loadOutEnd), sql`${jobs.loadOutEnd} >= ${now}`)!,
  ];
}
