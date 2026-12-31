import { and, asc, eq } from "drizzle-orm";
import type { Session } from "next-auth";
import { isClientUser } from "@/lib/auth/permissions";
import { clientOnlyActor, db, withOrgQuery } from "@/lib/db";
import { clientInventoryItems } from "@/lib/db/schema";
import {
  buildPortalInventoryReportCsv,
  type PortalInventoryReportRow,
} from "@/lib/inventory/portal-report-csv";
import { getSessionClientCompany } from "@/lib/org/context";
import { getOrgTimeZone } from "@/lib/org/time-zone";
import { dateKeyIn } from "@/lib/time/zone";

function attachmentFilename(companyName: string, timeZone: string): string {
  const slug = companyName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const safeSlug = slug || "inventory";
  const date = dateKeyIn(new Date(), timeZone);
  return `inventory-${safeSlug}-${date}.csv`;
}

export type PortalInventoryCsvExport = {
  csv: string;
  filename: string;
};

/**
 * Client portal inventory CSV scoped to the signed-in user's client company.
 * Caller must enforce client-only auth before invoking.
 */
export async function exportPortalInventoryCsvForSession(
  session: Session
): Promise<PortalInventoryCsvExport> {
  if (!db) {
    throw new Error("DATABASE_URL is not configured");
  }
  if (!isClientUser(session.user)) {
    throw new Error("Forbidden");
  }

  const company = await getSessionClientCompany(session);
  if (!company) {
    throw new Error("Forbidden");
  }

  const actor = clientOnlyActor(session.user, company.id);
  if (!actor) {
    throw new Error("Forbidden");
  }

  const orgId = session.user.orgId;
  const timeZone = await getOrgTimeZone(orgId);
  const rows = await withOrgQuery<PortalInventoryReportRow[]>(
    orgId,
    (database) =>
      database
        .select({
          sku: clientInventoryItems.sku,
          name: clientInventoryItems.name,
          totalQuantity: clientInventoryItems.totalQuantity,
          warehouseLocation: clientInventoryItems.warehouseLocation,
          photoStorageKey: clientInventoryItems.photoStorageKey,
          createdAt: clientInventoryItems.createdAt,
        })
        .from(clientInventoryItems)
        .where(
          and(
            eq(clientInventoryItems.orgId, orgId),
            eq(clientInventoryItems.clientCompanyId, company.id)
          )
        )
        .orderBy(asc(clientInventoryItems.name)),
    actor
  );

  return {
    csv: buildPortalInventoryReportCsv(rows, timeZone),
    filename: attachmentFilename(company.name, timeZone),
  };
}