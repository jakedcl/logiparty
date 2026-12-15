import { sql, type SQL } from "drizzle-orm";
import { LOCKING_JOB_STATUSES } from "@/lib/jobs/lock-window";

/**
 * Activating a job (draft → upcoming/ready) is check-then-act: count what other
 * jobs hold, then change the status. On neon-http there is no interactive
 * transaction, so the check and the write go into one batch (one transaction):
 *
 *   1. `jobLocksAdvisoryLock(orgId)` waits for any other activation in the same
 *      org to commit, so two activations can't both count the same free stock.
 *   2. The UPDATE's WHERE includes `jobFitsWithoutConflicts(...)`, the same rule
 *      as `assertJobCanHoldLocks`, written in SQL. Under READ COMMITTED each
 *      statement takes a fresh snapshot, so after the lock it sees the job the
 *      other activation just committed.
 *
 * If the UPDATE returns no row, the job didn't fit (or changed meanwhile) and
 * nothing in the batch that depends on it is written.
 */

const LOCK_NAMESPACE = "logiparty:job-locks:";

/** Transaction-scoped advisory lock shared by every activation in one org. */
export function jobLocksAdvisoryLock(orgId: string): SQL {
  return sql`SELECT pg_advisory_xact_lock(hashtextextended(${LOCK_NAMESPACE + orgId}, 0))`;
}

function lockingStatusList(): SQL {
  return sql.join(
    LOCKING_JOB_STATUSES.map((s) => sql`${s}`),
    sql`, `
  );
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
  const locking = lockingStatusList();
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
        AND d.needed > GREATEST(
          0,
          COALESCE(
            CASE WHEN d.item_type = 'client'
              THEN (SELECT ci.total_quantity FROM client_inventory_items ci
                    WHERE ci.id = d.item_id AND ci.org_id = ${orgId})
              ELSE (SELECT oi.total_quantity FROM inventory_items oi
                    WHERE oi.id = d.item_id AND oi.org_id = ${orgId})
            END,
            0
          )
          - COALESCE((
            SELECT SUM(ol.quantity_assigned)
            FROM job_inventory_lines ol
            JOIN jobs oj ON oj.id = ol.job_id
            WHERE ol.org_id = ${orgId}
              AND ol.item_type = d.item_type
              AND (CASE WHEN ol.item_type = 'client' THEN ol.client_item_id ELSE ol.org_item_id END) = d.item_id
              AND oj.id <> ${jobId}
              AND oj.status IN (${locking})
              AND (oj.load_out_end IS NULL OR oj.load_out_end >= ${asOf})
          ), 0)
        )
    )
    AND NOT EXISTS (
      SELECT 1
      FROM job_fleet_assignments fa
      JOIN job_fleet_assignments ofa
        ON ofa.fleet_vehicle_id = fa.fleet_vehicle_id AND ofa.org_id = ${orgId}
      JOIN jobs oj ON oj.id = ofa.job_id
      WHERE fa.job_id = ${jobId}
        AND fa.org_id = ${orgId}
        AND oj.id <> ${jobId}
        AND oj.status IN (${locking})
        AND (oj.load_out_end IS NULL OR oj.load_out_end >= ${asOf})
    )
  )`;
}
