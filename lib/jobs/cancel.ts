import { and, eq, inArray, sql, type SQL } from "drizzle-orm";
import { activityLogInsertIf } from "@/lib/activity/log";
import { withOrgQueries, withOrgQuery } from "@/lib/db";
import { jobs, type JobStatus } from "@/lib/db/schema";
import { jobSavedAt } from "@/lib/jobs/activation";
import { jobLocksAdvisoryLock } from "@/lib/jobs/activation-guard";
import { isLockingStatus, LOCKING_JOB_STATUSES } from "@/lib/jobs/status";

/** Units loaded and not yet returned, missing or damaged (`quantityStillOut`). */
function unitsStillOut(orgId: string, jobId: string): SQL<number> {
  return sql<number>`(
    SELECT COALESCE(SUM(GREATEST(0,
      l.quantity_loaded - l.quantity_returned - l.quantity_missing - l.quantity_damaged
    )), 0)::int
    FROM job_inventory_lines l
    WHERE l.job_id = ${jobId}::uuid AND l.org_id = ${orgId}::uuid
  )`;
}

export function unitsOutMessage(units: number): string {
  return `Can’t cancel yet: ${units} unit${units === 1 ? " is" : "s are"} still loaded or out on this job. Set loaded to 0 for anything that never left, or finish return check-in, then cancel.`;
}

/**
 * Cancel an upcoming or ready job. Locks follow the status, so its inventory and
 * vehicles are free as soon as this commits.
 *
 * Refused while goods are loaded or out: releasing them would show units as
 * available that aren't on the shelf. The check shares the org's advisory lock
 * with loading (`setLineQuantityLoaded`), so nothing can be loaded in between.
 */
export async function cancelLiveJob(args: {
  orgId: string;
  jobId: string;
  jobName: string;
  fromStatus: JobStatus;
  actorUserId: string;
  reason: string | null;
}): Promise<void> {
  const { orgId, jobId, jobName, fromStatus, actorUserId, reason } = args;
  const stamp = new Date();
  const results = await withOrgQueries(orgId, (database) => [
    database.execute(jobLocksAdvisoryLock(orgId)),
    database
      .update(jobs)
      .set({ status: "cancelled", updatedAt: stamp })
      .where(
        and(
          eq(jobs.id, jobId),
          eq(jobs.orgId, orgId),
          inArray(jobs.status, LOCKING_JOB_STATUSES),
          sql`${unitsStillOut(orgId, jobId)} = 0`
        )
      )
      .returning({ id: jobs.id }),
    activityLogInsertIf(
      database,
      {
        orgId,
        userId: actorUserId,
        jobId,
        action: `Cancelled job "${jobName}"`,
        entityType: "job",
        entityId: jobId,
        metadata: { from: fromStatus, to: "cancelled", reason },
      },
      jobSavedAt(jobId, stamp)
    ),
  ]);
  if ((results[1] as unknown[]).length > 0) return;

  const [job] = await withOrgQuery<{ status: JobStatus; unitsOut: number }[]>(
    orgId,
    (database) =>
      database
        .select({
          status: jobs.status,
          unitsOut: unitsStillOut(orgId, jobId),
        })
        .from(jobs)
        .where(and(eq(jobs.id, jobId), eq(jobs.orgId, orgId)))
        .limit(1)
  );
  if (!job) throw new Error("Job not found");
  if (!isLockingStatus(job.status)) {
    throw new Error("Only upcoming or ready jobs can be cancelled");
  }
  throw new Error(unitsOutMessage(Number(job.unitsOut)));
}
