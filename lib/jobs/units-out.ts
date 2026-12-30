import { and, eq, sql, type SQL } from "drizzle-orm";
import { withOrgQuery } from "@/lib/db";
import { jobs } from "@/lib/db/schema";

/**
 * Units loaded and not yet returned, missing or damaged (`quantityStillOut`),
 * for a whole job or one of its lines.
 */
export function unitsStillOut(
  orgId: string,
  jobId: string,
  lineId?: string
): SQL<number> {
  return sql<number>`(
    SELECT COALESCE(SUM(GREATEST(0,
      l.quantity_loaded - l.quantity_returned - l.quantity_missing - l.quantity_damaged
    )), 0)::int
    FROM job_inventory_lines l
    WHERE l.job_id = ${jobId}::uuid AND l.org_id = ${orgId}::uuid
    ${lineId ? sql`AND l.id = ${lineId}::uuid` : sql``}
  )`;
}

/** `action` completes both "Can’t … yet" and "then …". */
export function unitsOutMessage(units: number, action: string): string {
  return `Can’t ${action} yet: ${units} unit${units === 1 ? " is" : "s are"} still loaded or out. Set loaded to 0 for anything that never left, or finish return check-in, then ${action}.`;
}

/** A change was refused because goods are still out. The message is safe to show. */
export class UnitsOutError extends Error {}

/** Explain a refused write: throws UnitsOutError if goods are still out. */
export async function throwIfUnitsOut(args: {
  orgId: string;
  jobId: string;
  lineId?: string;
  action: string;
}): Promise<void> {
  const { orgId, jobId, lineId, action } = args;
  const [row] = await withOrgQuery<{ units: number }[]>(orgId, (database) =>
    database
      .select({ units: unitsStillOut(orgId, jobId, lineId) })
      .from(jobs)
      .where(and(eq(jobs.id, jobId), eq(jobs.orgId, orgId)))
      .limit(1)
  );
  const units = Number(row?.units ?? 0);
  if (units > 0) throw new UnitsOutError(unitsOutMessage(units, action));
}
