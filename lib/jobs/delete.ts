import { and, eq, sql } from "drizzle-orm";
import { activityLogInsertIf } from "@/lib/activity/log";
import { withOrgQueries } from "@/lib/db";
import { jobInventoryLines, jobs } from "@/lib/db/schema";
import { jobLocksAdvisoryLock } from "@/lib/jobs/activation-guard";
import { throwIfUnitsOut, unitsStillOut } from "@/lib/jobs/units-out";

/*
 * Deleting a job or a line also deletes the record of what was loaded, so both
 * are refused while goods are out. Like cancelling, the check shares the org's
 * advisory lock with loading, so nothing can be loaded in between.
 */

export async function deleteJobRecord(args: {
  orgId: string;
  jobId: string;
  jobName: string;
  actorUserId: string;
}): Promise<void> {
  const { orgId, jobId, jobName, actorUserId } = args;
  const results = await withOrgQueries(orgId, (database) => [
    database.execute(jobLocksAdvisoryLock(orgId)),
    database
      .delete(jobs)
      .where(
        and(
          eq(jobs.id, jobId),
          eq(jobs.orgId, orgId),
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
        action: `Deleted job "${jobName}"`,
        entityType: "job",
        entityId: jobId,
      },
      sql`NOT EXISTS (SELECT 1 FROM jobs WHERE id = ${jobId}::uuid)`
    ),
  ]);
  if ((results[1] as unknown[]).length > 0) return;
  await throwIfUnitsOut({ orgId, jobId, action: "delete this job" });
  throw new Error("Job not found");
}

export async function deleteInventoryLineRecord(args: {
  orgId: string;
  jobId: string;
  lineId: string;
  actorUserId: string;
}): Promise<void> {
  const { orgId, jobId, lineId, actorUserId } = args;
  const results = await withOrgQueries(orgId, (database) => [
    database.execute(jobLocksAdvisoryLock(orgId)),
    database
      .delete(jobInventoryLines)
      .where(
        and(
          eq(jobInventoryLines.id, lineId),
          eq(jobInventoryLines.jobId, jobId),
          eq(jobInventoryLines.orgId, orgId),
          sql`${unitsStillOut(orgId, jobId, lineId)} = 0`
        )
      )
      .returning({ id: jobInventoryLines.id }),
    activityLogInsertIf(
      database,
      {
        orgId,
        userId: actorUserId,
        jobId,
        action: "Removed inventory line from job",
        entityType: "job_inventory_line",
        entityId: lineId,
      },
      sql`NOT EXISTS (SELECT 1 FROM job_inventory_lines WHERE id = ${lineId}::uuid)`
    ),
  ]);
  if ((results[1] as unknown[]).length > 0) return;
  await throwIfUnitsOut({ orgId, jobId, lineId, action: "remove this item" });
  throw new Error("Inventory line not found");
}
