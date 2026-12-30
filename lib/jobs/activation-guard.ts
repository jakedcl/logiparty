import { sql, type SQL } from "drizzle-orm";
import type { JobInventoryItemType } from "@/lib/db/schema";
import { LOCKING_JOB_STATUSES } from "@/lib/jobs/status";

/**
 * Taking stock or a vehicle for a job is check-then-act: count what other jobs
 * hold, then write. That covers activating a job (draft → upcoming/ready),
 * moving an ended job's dates forward, adding or raising an inventory line, and
 * assigning a vehicle. On neon-http there is no interactive transaction, so the
 * check and the write go into one batch (one transaction):
 *
 *   1. `jobLocksAdvisoryLock(orgId)` waits for any other such write in the same
 *      org to commit, so two of them can't both count the same free stock.
 *   2. The write's WHERE includes the matching rule below, written in SQL. Under
 *      READ COMMITTED each statement takes a fresh snapshot, so after the lock
 *      it sees what the other write just committed.
 *
 * If the write returns no row, the job didn't fit (or changed meanwhile) and
 * nothing in the batch that depends on it is written.
 */

const LOCK_NAMESPACE = "logiparty:job-locks:";

/** Transaction-scoped advisory lock shared by every write that takes stock in one org. */
export function jobLocksAdvisoryLock(orgId: string): SQL {
  return sql`SELECT pg_advisory_xact_lock(hashtextextended(${LOCK_NAMESPACE + orgId}, 0))`;
}

function lockingStatusList(): SQL {
  return sql.join(
    LOCKING_JOB_STATUSES.map((s) => sql`${s}`),
    sql`, `
  );
}

/** Joined job row `oj` is another job whose locks are active (`lockActiveConditions`). */
function otherActiveJob(jobId: string, asOf: Date): SQL {
  return sql`oj.id <> ${jobId}
        AND oj.status IN (${lockingStatusList()})
        AND (oj.load_out_end IS NULL OR oj.load_out_end >= ${asOf})`;
}

/** Units of one item this job may use: `total − locked on other active jobs`. */
function unitsFreeForJob(args: {
  orgId: string;
  jobId: string;
  itemType: SQL;
  itemId: SQL;
  asOf: Date;
}): SQL {
  const { orgId, jobId, itemType, itemId, asOf } = args;
  return sql`GREATEST(
    0,
    COALESCE(
      CASE WHEN ${itemType} = 'client'
        THEN (SELECT ci.total_quantity FROM client_inventory_items ci
              WHERE ci.id = ${itemId} AND ci.org_id = ${orgId})
        ELSE (SELECT oi.total_quantity FROM inventory_items oi
              WHERE oi.id = ${itemId} AND oi.org_id = ${orgId})
      END,
      0
    )
    - COALESCE((
      SELECT SUM(ol.quantity_assigned)
      FROM job_inventory_lines ol
      JOIN jobs oj ON oj.id = ol.job_id
      WHERE ol.org_id = ${orgId}
        AND ol.item_type = ${itemType}
        AND (CASE WHEN ol.item_type = 'client' THEN ol.client_item_id ELSE ol.org_item_id END) = ${itemId}
        AND ${otherActiveJob(jobId, asOf)}
    ), 0)
  )`;
}

/**
 * True when job `jobId` can hold its locks: for every inventory item on it, the
 * units it needs fit in `total − locked on other active jobs`, and none of its
 * vehicles is on another active job. "Active" matches `lockActiveConditions`:
 * status upcoming/ready and load_out_end is null or not yet passed.
 */
export function jobFitsWithoutConflicts(
  orgId: string,
  jobId: string,
  asOf: Date
): SQL {
  return sql`(
    NOT EXISTS (
      SELECT 1
      FROM (
        SELECT
          l.item_type,
          CASE WHEN l.item_type = 'client' THEN l.client_item_id ELSE l.org_item_id END AS item_id,
          SUM(l.quantity_assigned) AS needed
        FROM job_inventory_lines l
        WHERE l.job_id = ${jobId} AND l.org_id = ${orgId}
        GROUP BY 1, 2
      ) d
      WHERE d.item_id IS NOT NULL
        AND d.needed > ${unitsFreeForJob({
          orgId,
          jobId,
          itemType: sql`d.item_type`,
          itemId: sql`d.item_id`,
          asOf,
        })}
    )
    AND NOT EXISTS (
      SELECT 1
      FROM job_fleet_assignments fa
      JOIN job_fleet_assignments ofa
        ON ofa.fleet_vehicle_id = fa.fleet_vehicle_id AND ofa.org_id = ${orgId}
      JOIN jobs oj ON oj.id = ofa.job_id
      WHERE fa.job_id = ${jobId}
        AND fa.org_id = ${orgId}
        AND ${otherActiveJob(jobId, asOf)}
    )
  )`;
}

/** False once the job is cancelled, so nothing new lands on it. */
export function jobNotCancelled(orgId: string, jobId: string): SQL {
  return sql`EXISTS (
    SELECT 1 FROM jobs cj
    WHERE cj.id = ${jobId} AND cj.org_id = ${orgId} AND cj.status <> 'cancelled'
  )`;
}

/** SQL twin of `assertAssignmentFits`: this line plus the job's other lines fit. */
export function lineFitsOnJob(args: {
  orgId: string;
  jobId: string;
  itemType: JobInventoryItemType;
  itemId: string;
  quantityAssigned: number;
  /** The line being written, so its stored quantity isn't counted twice. */
  lineId: string;
  asOf: Date;
}): SQL {
  const { orgId, jobId, quantityAssigned, lineId, asOf } = args;
  const itemType = sql`${args.itemType}::job_inventory_item_type`;
  const itemId = sql`${args.itemId}::uuid`;
  return sql`(
    ${quantityAssigned}::int + COALESCE((
      SELECT SUM(sl.quantity_assigned)
      FROM job_inventory_lines sl
      WHERE sl.job_id = ${jobId}
        AND sl.org_id = ${orgId}
        AND sl.id <> ${lineId}
        AND sl.item_type = ${itemType}
        AND (CASE WHEN sl.item_type = 'client' THEN sl.client_item_id ELSE sl.org_item_id END) = ${itemId}
    ), 0) <= ${unitsFreeForJob({ orgId, jobId, itemType, itemId, asOf })}
  )`;
}

/** SQL twin of `assertFleetAssignable`: no other active job has this vehicle. */
export function vehicleFreeForJob(args: {
  orgId: string;
  jobId: string;
  fleetVehicleId: string;
  asOf: Date;
}): SQL {
  const { orgId, jobId, fleetVehicleId, asOf } = args;
  return sql`NOT EXISTS (
    SELECT 1
    FROM job_fleet_assignments ofa
    JOIN jobs oj ON oj.id = ofa.job_id
    WHERE ofa.fleet_vehicle_id = ${fleetVehicleId}
      AND ofa.org_id = ${orgId}
      AND ${otherActiveJob(jobId, asOf)}
  )`;
}
