import { and, eq, sql, type SQL } from "drizzle-orm";
import { activityLogInsertIf, type ActivityEntry } from "@/lib/activity/log";
import { withOrgQueries, withOrgQuery } from "@/lib/db";
import {
  fleetVehicles,
  jobFleetAssignments,
  jobInventoryLines,
  jobs,
  type Job,
  type JobInventoryItemType,
  type JobStatus,
} from "@/lib/db/schema";
import {
  jobFitsWithoutConflicts,
  jobLocksAdvisoryLock,
} from "@/lib/jobs/activation-guard";
import { listFleetHolds } from "@/lib/jobs/fleet-locks";
import {
  getItemTotalQuantity,
  getLockedQuantity,
} from "@/lib/jobs/inventory-locks";
import { lockActiveConditions } from "@/lib/jobs/lock-window";
import { isLockingStatus } from "@/lib/jobs/status";
import { throwIfUnitsOut, unitsStillOut } from "@/lib/jobs/units-out";
import { getEffectiveNow } from "@/lib/time/effective-now";

/**
 * A job starts holding locks when it moves from a non-locking status (draft,
 * completed, denied) to a locking one (upcoming, ready). Draft jobs hold no
 * locks, so availability must be re-checked at that moment.
 */
export function startsHoldingLocks(from: JobStatus, to: JobStatus): boolean {
  return !isLockingStatus(from) && isLockingStatus(to);
}

/**
 * True when saving `next` over `current` makes the job start holding locks:
 * its status becomes a locking one, or it is live but its load-out end had
 * passed (locks released) and the new dates bring it back.
 */
export function needsLockCheck(
  current: { status: JobStatus; loadOutEnd: Date | null },
  next: { status: JobStatus; loadOutEnd: Date | null },
  now: Date
): boolean {
  if (startsHoldingLocks(current.status, next.status)) return true;
  return holdsLocks(next, now) && !holdsLocks(current, now);
}

type LockFields = { status: JobStatus; loadOutEnd: Date | null };

function holdsLocks(job: LockFields, now: Date): boolean {
  return (
    isLockingStatus(job.status) &&
    (job.loadOutEnd === null || job.loadOutEnd >= now)
  );
}

/**
 * What saving `next` over `current` would do that must wait until the goods are
 * back, or null: close a live job, or move its load-out end into the past. Both
 * would show units as available that aren't on the shelf. Other date changes
 * are fine while goods are out, such as an event that runs longer.
 */
export function needsGoodsBack(
  current: LockFields,
  next: LockFields,
  now: Date
): string | null {
  if (isLockingStatus(current.status) && !isLockingStatus(next.status)) {
    return next.status === "completed"
      ? "complete this job"
      : `change this job to ${next.status}`;
  }
  return holdsLocks(current, now) && !holdsLocks(next, now)
    ? "set load-out to a past date"
    : null;
}

export type DemandLine = {
  itemType: JobInventoryItemType;
  itemId: string;
  quantity: number;
};

export type InventoryConflict = {
  itemType: JobInventoryItemType;
  itemId: string;
  needed: number;
  total: number;
  lockedElsewhere: number;
  available: number;
};

const key = (itemType: JobInventoryItemType, itemId: string) =>
  `${itemType}:${itemId}`;

/**
 * Pure check: sum this job's demand per item (several lines can point at the
 * same item) and compare with `total - lockedElsewhere`.
 */
export function findInventoryConflicts(args: {
  lines: DemandLine[];
  totals: ReadonlyMap<string, number>;
  lockedElsewhere: ReadonlyMap<string, number>;
}): InventoryConflict[] {
  const needed = new Map<string, DemandLine & { quantity: number }>();
  for (const line of args.lines) {
    const k = key(line.itemType, line.itemId);
    const existing = needed.get(k);
    if (existing) existing.quantity += line.quantity;
    else needed.set(k, { ...line });
  }

  const conflicts: InventoryConflict[] = [];
  for (const [k, demand] of needed) {
    const total = args.totals.get(k) ?? 0;
    const lockedElsewhere = args.lockedElsewhere.get(k) ?? 0;
    const available = Math.max(0, total - lockedElsewhere);
    if (demand.quantity > available) {
      conflicts.push({
        itemType: demand.itemType,
        itemId: demand.itemId,
        needed: demand.quantity,
        total,
        lockedElsewhere,
        available,
      });
    }
  }
  return conflicts;
}

export function describeConflicts(
  inventory: InventoryConflict[],
  vehicles: { vehicleName: string; jobName: string }[]
): string {
  const parts: string[] = [];
  for (const c of inventory) {
    parts.push(
      `${c.needed} needed but only ${c.available} available for inventory item ${c.itemId} (${c.total} total, ${c.lockedElsewhere} locked on other jobs)`
    );
  }
  for (const { vehicleName, jobName } of vehicles) {
    parts.push(`${vehicleName} is booked on ${jobName}`);
  }
  return `Cannot hold inventory and vehicles for this job: ${parts.join("; ")}`;
}

/**
 * Throws if this job's inventory lines or fleet assignments would exceed what
 * is free once it holds locks. Call before moving a job into upcoming/ready.
 */
export async function assertJobCanHoldLocks(args: {
  orgId: string;
  jobId: string;
}): Promise<void> {
  const { orgId, jobId } = args;

  const [lineRows, fleetRows, holds] = await Promise.all([
    withOrgQuery<
      {
        itemType: JobInventoryItemType;
        clientItemId: string | null;
        orgItemId: string | null;
        quantityAssigned: number;
      }[]
    >(orgId, (database) =>
      database
        .select({
          itemType: jobInventoryLines.itemType,
          clientItemId: jobInventoryLines.clientItemId,
          orgItemId: jobInventoryLines.orgItemId,
          quantityAssigned: jobInventoryLines.quantityAssigned,
        })
        .from(jobInventoryLines)
        .where(
          and(
            eq(jobInventoryLines.jobId, jobId),
            eq(jobInventoryLines.orgId, orgId)
          )
        )
    ),
    withOrgQuery<{ fleetVehicleId: string; vehicleName: string }[]>(orgId, (database) =>
      database
        .select({
          fleetVehicleId: jobFleetAssignments.fleetVehicleId,
          vehicleName: fleetVehicles.name,
        })
        .from(jobFleetAssignments)
        .innerJoin(
          fleetVehicles,
          eq(jobFleetAssignments.fleetVehicleId, fleetVehicles.id)
        )
        .where(
          and(
            eq(jobFleetAssignments.jobId, jobId),
            eq(jobFleetAssignments.orgId, orgId)
          )
        )
    ),
    listFleetHolds({ orgId, excludeJobId: jobId }),
  ]);

  const lines: DemandLine[] = [];
  for (const row of lineRows) {
    const itemId = row.itemType === "client" ? row.clientItemId : row.orgItemId;
    if (!itemId) continue;
    lines.push({
      itemType: row.itemType,
      itemId,
      quantity: row.quantityAssigned,
    });
  }

  const distinct = new Map<string, DemandLine>();
  for (const line of lines) distinct.set(key(line.itemType, line.itemId), line);

  const totals = new Map<string, number>();
  const lockedElsewhere = new Map<string, number>();
  await Promise.all(
    [...distinct.entries()].map(async ([k, line]) => {
      const [total, locked] = await Promise.all([
        getItemTotalQuantity({
          orgId,
          itemType: line.itemType,
          itemId: line.itemId,
        }),
        getLockedQuantity({
          orgId,
          itemType: line.itemType,
          itemId: line.itemId,
          excludeJobId: jobId,
        }),
      ]);
      totals.set(k, total);
      lockedElsewhere.set(k, locked);
    })
  );

  const inventoryConflicts = findInventoryConflicts({
    lines,
    totals,
    lockedElsewhere,
  });

  const vehicleConflicts = fleetRows.flatMap(({ fleetVehicleId, vehicleName }) => {
    const hold = holds.find((h) => h.fleetVehicleId === fleetVehicleId);
    return hold ? [{ vehicleName, jobName: hold.jobName }] : [];
  });

  if (inventoryConflicts.length > 0 || vehicleConflicts.length > 0) {
    throw new Error(describeConflicts(inventoryConflicts, vehicleConflicts));
  }
}

/** True when this batch's guarded UPDATE of the job, stamped `stamp`, applied. */
export function jobSavedAt(jobId: string, stamp: Date): SQL {
  return sql`EXISTS (SELECT 1 FROM jobs WHERE id = ${jobId}::uuid AND updated_at = ${stamp.toISOString()}::timestamptz)`;
}

const JOB_CHANGED_MESSAGE =
  "This job was changed by someone else while you were saving. Reload and try again.";

/**
 * Make a job hold its locks (move it to upcoming/ready, or bring an ended live
 * job's dates forward) without double-booking.
 *
 * `assertJobCanHoldLocks` runs first for a clear message in the usual case.
 * The write itself is one batch: take the org's activation lock, then update
 * only if the job is still in `fromStatus` and still fits (checked in SQL), and
 * write the activity entry only if that update happened. Two staff approving
 * jobs that need the same stock at the same moment can't both succeed: the
 * second waits for the first to commit, then sees its lock.
 */
export async function activateJobHoldingLocks(args: {
  orgId: string;
  jobId: string;
  fromStatus: JobStatus;
  set: Partial<typeof jobs.$inferInsert> & { status: JobStatus };
  activity: ActivityEntry;
}): Promise<void> {
  const { orgId, jobId, fromStatus, set, activity } = args;

  await assertJobCanHoldLocks({ orgId, jobId });

  const stamp = new Date();
  const asOf = await getEffectiveNow();
  const results = await withOrgQueries(orgId, (database) => [
    database.execute(jobLocksAdvisoryLock(orgId)),
    database
      .update(jobs)
      .set({ ...set, updatedAt: stamp })
      .where(
        and(
          eq(jobs.id, jobId),
          eq(jobs.orgId, orgId),
          eq(jobs.status, fromStatus),
          jobFitsWithoutConflicts(orgId, jobId, asOf)
        )
      )
      .returning({ id: jobs.id }),
    activityLogInsertIf(
      database,
      activity,
      jobSavedAt(jobId, stamp)
    ),
  ]);

  const updated = results[1] as { id: string }[];
  if (updated.length > 0) return;

  // Nothing was written. Say why: the job changed, or stock was just taken.
  const rows = await withOrgQuery<{ status: JobStatus }[]>(orgId, (database) =>
    database
      .select({ status: jobs.status })
      .from(jobs)
      .where(and(eq(jobs.id, jobId), eq(jobs.orgId, orgId)))
      .limit(1)
  );
  if (!rows[0]) throw new Error("Job not found");
  if (rows[0].status !== fromStatus) throw new Error(JOB_CHANGED_MESSAGE);
  await assertJobCanHoldLocks({ orgId, jobId });
  throw new Error(
    "Cannot hold inventory and vehicles for this job: something it needs was just taken by another job. Reload and try again."
  );
}

/**
 * Save edited job fields. Goes through `activateJobHoldingLocks` when the edit
 * makes the job start holding locks. Otherwise it is a plain update that only
 * applies if the job is still as the caller read it: same status and, when the
 * job stays live, locks not released meanwhile. An edit that releases the locks
 * is refused while goods are out (`needsGoodsBack`), under the same advisory
 * lock as loading.
 */
export async function saveJobFields(args: {
  orgId: string;
  current: Pick<Job, "id" | "status" | "loadOutEnd">;
  set: Partial<typeof jobs.$inferInsert> & {
    status: JobStatus;
    loadOutEnd: Date | null;
  };
  activity: ActivityEntry;
}): Promise<void> {
  const { orgId, current, set, activity } = args;
  const now = await getEffectiveNow();

  if (needsLockCheck(current, set, now)) {
    await activateJobHoldingLocks({
      orgId,
      jobId: current.id,
      fromStatus: current.status,
      set,
      activity,
    });
    return;
  }

  const blockedAction = needsGoodsBack(current, set, now);
  const stamp = new Date();
  const results = await withOrgQueries(orgId, (database) => [
    database.execute(jobLocksAdvisoryLock(orgId)),
    database
      .update(jobs)
      .set({ ...set, updatedAt: stamp })
      .where(
        and(
          eq(jobs.id, current.id),
          eq(jobs.orgId, orgId),
          eq(jobs.status, current.status),
          ...(holdsLocks(set, now) ? lockActiveConditions(now) : []),
          ...(blockedAction
            ? [sql`${unitsStillOut(orgId, current.id)} = 0`]
            : [])
        )
      )
      .returning({ id: jobs.id }),
    activityLogInsertIf(database, activity, jobSavedAt(current.id, stamp)),
  ]);
  if ((results[1] as { id: string }[]).length > 0) return;
  if (blockedAction) {
    await throwIfUnitsOut({ orgId, jobId: current.id, action: blockedAction });
  }
  throw new Error(JOB_CHANGED_MESSAGE);
}
