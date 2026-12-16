"use server";

import { and, eq, gt, inArray, sql } from "drizzle-orm";
import { canManageJobs } from "@/lib/auth/permissions";
import { db, withOrgQuery } from "@/lib/db";
import {
  clientCompanies,
  clientInventoryItems,
  inventoryItems,
  jobInventoryLines,
  jobs,
} from "@/lib/db/schema";
import {
  partitionOutLateRows,
  type OutLateReportRow,
  type RawOutLateCandidate,
} from "@/lib/jobs/out-late";
import { requireSession } from "@/lib/org/context";

export type OutLateReportPayload = {
  outNow: OutLateReportRow[];
  returningLate: OutLateReportRow[];
};

async function requireOutLateAccess() {
  const session = await requireSession();
  if (!canManageJobs(session.user)) throw new Error("Forbidden");
  if (!db) throw new Error("Database not configured");
  return session;
}

/**
 * Loads inventory lines that may appear on the Out now / Returning late report,
 * then classifies them in application code (see lib/jobs/out-late.ts).
 */
export async function loadOutLateReport(
  orgId: string,
  now: Date = new Date()
): Promise<OutLateReportPayload> {
  const session = await requireOutLateAccess();
  if (session.user.orgId !== orgId) throw new Error("Forbidden");

  const lineRows = await withOrgQuery<
    {
      lineId: string;
      jobId: string;
      jobName: string;
      jobStatus: string;
      clientName: string;
      itemType: "client" | "org";
      clientItemId: string | null;
      orgItemId: string | null;
      quantityLoaded: number;
      quantityReturned: number;
      quantityMissing: number;
      quantityDamaged: number;
      returnCheckedInAt: Date | null;
      loadInStart: Date | null;
      loadOutEnd: Date | null;
    }[]
  >(orgId, (database) =>
    database
      .select({
        lineId: jobInventoryLines.id,
        jobId: jobs.id,
        jobName: jobs.name,
        jobStatus: jobs.status,
        clientName: clientCompanies.name,
        itemType: jobInventoryLines.itemType,
        clientItemId: jobInventoryLines.clientItemId,
        orgItemId: jobInventoryLines.orgItemId,
        quantityLoaded: jobInventoryLines.quantityLoaded,
        quantityReturned: jobInventoryLines.quantityReturned,
        quantityMissing: jobInventoryLines.quantityMissing,
        quantityDamaged: jobInventoryLines.quantityDamaged,
        returnCheckedInAt: jobInventoryLines.returnCheckedInAt,
        loadInStart: jobs.loadInStart,
        loadOutEnd: jobs.loadOutEnd,
      })
      .from(jobInventoryLines)
      .innerJoin(jobs, eq(jobInventoryLines.jobId, jobs.id))
      .innerJoin(clientCompanies, eq(jobs.clientCompanyId, clientCompanies.id))
      .where(
        and(
          eq(jobInventoryLines.orgId, orgId),
          gt(jobInventoryLines.quantityLoaded, 0),
          sql`(
            ${jobInventoryLines.quantityLoaded} > (
              ${jobInventoryLines.quantityReturned} +
              ${jobInventoryLines.quantityMissing} +
              ${jobInventoryLines.quantityDamaged}
            )
            OR ${jobInventoryLines.quantityMissing} > 0
          )`
        )
      )
  );

  if (lineRows.length === 0) {
    return { outNow: [], returningLate: [] };
  }

  const clientItemIds = lineRows
    .map((r) => r.clientItemId)
    .filter((id): id is string => Boolean(id));
  const orgItemIds = lineRows
    .map((r) => r.orgItemId)
    .filter((id): id is string => Boolean(id));

  const [clientItems, orgItems] = await Promise.all([
    clientItemIds.length === 0
      ? Promise.resolve([] as (typeof clientInventoryItems.$inferSelect)[])
      : withOrgQuery<(typeof clientInventoryItems.$inferSelect)[]>(orgId, (database) =>
          database
            .select()
            .from(clientInventoryItems)
            .where(
              and(
                eq(clientInventoryItems.orgId, orgId),
                inArray(clientInventoryItems.id, clientItemIds)
              )
            )
        ),
    orgItemIds.length === 0
      ? Promise.resolve([] as (typeof inventoryItems.$inferSelect)[])
      : withOrgQuery<(typeof inventoryItems.$inferSelect)[]>(orgId, (database) =>
          database
            .select()
            .from(inventoryItems)
            .where(
              and(
                eq(inventoryItems.orgId, orgId),
                inArray(inventoryItems.id, orgItemIds)
              )
            )
        ),
  ]);

  const clientById = new Map(clientItems.map((i) => [i.id, i]));
  const orgById = new Map(orgItems.map((i) => [i.id, i]));

  const candidates: RawOutLateCandidate[] = lineRows.map((row) => {
    let itemName = "Unknown item";
    let itemSku: string | null = null;
    if (row.itemType === "client" && row.clientItemId) {
      const item = clientById.get(row.clientItemId);
      itemName = item?.name ?? itemName;
      itemSku = item?.sku ?? null;
    } else if (row.orgItemId) {
      const item = orgById.get(row.orgItemId);
      itemName = item?.name ?? itemName;
      itemSku = item?.sku ?? null;
    }

    return {
      lineId: row.lineId,
      jobId: row.jobId,
      jobName: row.jobName,
      jobStatus: row.jobStatus,
      clientName: row.clientName,
      itemType: row.itemType,
      itemSku,
      itemName,
      loadInStart: row.loadInStart,
      loadOutEnd: row.loadOutEnd,
      quantityLoaded: row.quantityLoaded,
      quantityReturned: row.quantityReturned,
      quantityMissing: row.quantityMissing,
      quantityDamaged: row.quantityDamaged,
      returnCheckedInAt: row.returnCheckedInAt,
    };
  });

  return partitionOutLateRows(candidates, now);
}