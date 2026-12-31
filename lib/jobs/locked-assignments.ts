import { and, eq, gte, lte, or, sql, type SQL } from "drizzle-orm";
import { activityLogInsertIf, type ActivityEntry } from "@/lib/activity/log";
import { withOrgQueries } from "@/lib/db";
import { jobInventoryLines, type JobInventoryItemType } from "@/lib/db/schema";
import {
  jobLocksAdvisoryLock,
  jobNotCancelled,
  lineFitsOnJob,
  vehicleFreeForJob,
} from "@/lib/jobs/activation-guard";
import { assertFleetAssignable } from "@/lib/jobs/fleet-locks";
import { assertAssignmentFits } from "@/lib/jobs/inventory-locks";
import { getEffectiveNow } from "@/lib/time/effective-now";

/**
 * Inventory and vehicle writes on a job, safe against another manager doing the
 * same thing at the same moment. Same shape as `activateJobHoldingLocks`: a
 * friendly check first, then one batch that takes the org's advisory lock and
 * writes only if the rule still holds (see activation-guard.ts).
 */

type LineItem = { itemType: JobInventoryItemType; itemId: string };

type LineArgs = LineItem & {
  orgId: string;
  jobId: string;
  lineId: string;
  quantityAssigned: number;
  activity: ActivityEntry;
};

const JUST_TAKEN =
  "Someone else changed this job or its inventory while you were saving. Reload and try again.";

function lineExists(lineId: string, jobId: string): SQL {
  return sql`EXISTS (SELECT 1 FROM job_inventory_lines WHERE id = ${lineId}::uuid AND job_id = ${jobId}::uuid)`;
}

export async function addInventoryLine(args: LineArgs): Promise<void> {
  const { orgId, jobId, lineId, itemType, itemId, quantityAssigned } = args;
  await assertAssignmentFits(args);

  const asOf = await getEffectiveNow();
  const results = await withOrgQueries(orgId, (database) => [
    database.execute(jobLocksAdvisoryLock(orgId)),
    database.execute(sql`
      INSERT INTO job_inventory_lines
        (id, job_id, org_id, item_type, client_item_id, org_item_id, quantity_assigned, quantity_loaded)
      SELECT
        ${lineId}::uuid,
        ${jobId}::uuid,
        ${orgId}::uuid,
        ${itemType}::job_inventory_item_type,
        ${itemType === "client" ? itemId : null}::uuid,
        ${itemType === "org" ? itemId : null}::uuid,
        ${quantityAssigned}::int,
        0
      WHERE ${lineFitsOnJob({ ...args, asOf })}
        AND ${jobNotCancelled(orgId, jobId)}
      RETURNING id`),
    activityLogInsertIf(database, args.activity, lineExists(lineId, jobId)),
  ]);
  if ((results[1] as { rows: unknown[] }).rows.length > 0) return;

  await assertAssignmentFits(args);
  throw new Error(JUST_TAKEN);
}

export async function changeInventoryLineQuantity(
  args: LineArgs
): Promise<void> {
  const { orgId, jobId, lineId, quantityAssigned } = args;
  await assertAssignmentFits({ ...args, excludeLineId: lineId });

  const asOf = await getEffectiveNow();
  const fits = sql`${lineFitsOnJob({ ...args, asOf })} AND ${jobNotCancelled(orgId, jobId)}`;
  const results = await withOrgQueries(orgId, (database) => [
    database.execute(jobLocksAdvisoryLock(orgId)),
    database
      .update(jobInventoryLines)
      .set({ quantityAssigned })
      .where(
        and(
          eq(jobInventoryLines.id, lineId),
          eq(jobInventoryLines.jobId, jobId),
          eq(jobInventoryLines.orgId, orgId),
          lte(jobInventoryLines.quantityLoaded, quantityAssigned),
          fits
        )
      )
      .returning({ id: jobInventoryLines.id }),
    activityLogInsertIf(
      database,
      args.activity,
      sql`EXISTS (SELECT 1 FROM job_inventory_lines WHERE id = ${lineId}::uuid AND quantity_assigned = ${quantityAssigned}::int) AND ${fits}`
    ),
  ]);
  if ((results[1] as unknown[]).length > 0) return;

  await assertAssignmentFits({ ...args, excludeLineId: lineId });
  throw new Error(JUST_TAKEN);
}

/** Record what is on the truck. Never more than the line's assigned quantity. */
export async function setLineQuantityLoaded(args: {
  orgId: string;
  jobId: string;
  lineId: string;
  quantityLoaded: number;
  activity: ActivityEntry;
}): Promise<void> {
  const { orgId, jobId, lineId, quantityLoaded } = args;
  const results = await withOrgQueries(orgId, (database) => [
    database.execute(jobLocksAdvisoryLock(orgId)),
    database
      .update(jobInventoryLines)
      .set({ quantityLoaded })
      .where(
        and(
          eq(jobInventoryLines.id, lineId),
          eq(jobInventoryLines.jobId, jobId),
          eq(jobInventoryLines.orgId, orgId),
          gte(jobInventoryLines.quantityAssigned, quantityLoaded),
          jobNotCancelled(orgId, jobId),
          // A finished job can have its count corrected down, never loaded.
          or(
            gte(jobInventoryLines.quantityLoaded, quantityLoaded),
            sql`EXISTS (SELECT 1 FROM jobs WHERE id = ${jobId}::uuid AND status NOT IN ('completed', 'denied'))`
          )
        )
      )
      .returning({ id: jobInventoryLines.id }),
    activityLogInsertIf(
      database,
      args.activity,
      sql`EXISTS (SELECT 1 FROM job_inventory_lines WHERE id = ${lineId}::uuid AND quantity_loaded = ${quantityLoaded}::int) AND ${jobNotCancelled(orgId, jobId)}`
    ),
  ]);
  if ((results[1] as unknown[]).length === 0) throw new Error(JUST_TAKEN);
}

export async function assignVehicle(args: {
  orgId: string;
  jobId: string;
  fleetVehicleId: string;
  activity: ActivityEntry;
}): Promise<void> {
  const { orgId, jobId, fleetVehicleId } = args;
  await assertFleetAssignable(args);

  const asOf = await getEffectiveNow();
  const results = await withOrgQueries(orgId, (database) => [
    database.execute(jobLocksAdvisoryLock(orgId)),
    database.execute(sql`
      INSERT INTO job_fleet_assignments (job_id, fleet_vehicle_id, org_id)
      SELECT ${jobId}::uuid, ${fleetVehicleId}::uuid, ${orgId}::uuid
      WHERE ${vehicleFreeForJob({ orgId, jobId, fleetVehicleId, asOf })}
        AND ${jobNotCancelled(orgId, jobId)}
      RETURNING fleet_vehicle_id`),
    activityLogInsertIf(
      database,
      args.activity,
      sql`EXISTS (SELECT 1 FROM job_fleet_assignments WHERE job_id = ${jobId}::uuid AND fleet_vehicle_id = ${fleetVehicleId}::uuid)`
    ),
  ]);
  if ((results[1] as { rows: unknown[] }).rows.length > 0) return;

  await assertFleetAssignable(args);
  throw new Error(
    "This vehicle or job was just changed by someone else. Reload and try again."
  );
}
