"use server";

import { randomUUID } from "crypto";
import type { BatchItem } from "drizzle-orm/batch";
import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { activityLogInsert } from "@/lib/activity/log";
import {
  canManageClientInventory,
  canManageOrgInventory,
} from "@/lib/auth/permissions";
import { db, withOrgQueries, withOrgQuery } from "@/lib/db";
import {
  clientCompanies,
  clientInventoryItems,
  inventoryItems,
} from "@/lib/db/schema";
import {
  assertInventoryCsvByteSize,
  chunkArray,
  INVENTORY_CSV_IMPORT_BATCH_SIZE,
  parseAndValidateInventoryCsv,
  planInventoryCsvImport,
  type InventoryCsvDuplicateMode,
  type InventoryCsvRowError,
  type PlannedCsvImportOp,
} from "@/lib/inventory/csv-import";
import { getSessionStaffTags, requireSession } from "@/lib/org/context";

export type InventoryCsvCatalog = "org" | "client";

export type InventoryCsvPreviewResult = {
  validCount: number;
  errorCount: number;
  errors: InventoryCsvRowError[];
};

export type InventoryCsvImportResult = InventoryCsvPreviewResult & {
  created: number;
  updated: number;
  skipped: number;
};

function parseDuplicateMode(
  raw: FormDataEntryValue | null
): InventoryCsvDuplicateMode {
  const v = String(raw ?? "skip").trim().toLowerCase();
  return v === "update" ? "update" : "skip";
}

async function readCsvFromFormData(formData: FormData): Promise<string> {
  const file = formData.get("csvFile");
  if (file instanceof File && file.size > 0) {
    assertInventoryCsvByteSize(file.size);
    const text = await file.text();
    assertInventoryCsvByteSize(Buffer.byteLength(text, "utf8"));
    return text;
  }
  const pasted = String(formData.get("csvText") ?? "");
  if (pasted.trim()) {
    assertInventoryCsvByteSize(Buffer.byteLength(pasted, "utf8"));
    return pasted;
  }
  throw new Error("Choose a CSV file to import");
}

async function assertClientCompanyInOrg(orgId: string, clientCompanyId: string) {
  const rows = await withOrgQuery<{ id: string }[]>(orgId, (database) =>
    database
      .select({ id: clientCompanies.id })
      .from(clientCompanies)
      .where(
        and(
          eq(clientCompanies.id, clientCompanyId),
          eq(clientCompanies.orgId, orgId)
        )
      )
      .limit(1)
  );
  if (!rows[0]) throw new Error("Client company not found");
}

async function loadExistingSkus(
  orgId: string,
  catalog: InventoryCsvCatalog,
  clientCompanyId: string | null,
  skus: string[]
): Promise<Map<string, { id: string; sku: string }>> {
  if (skus.length === 0) return new Map();

  const rows =
    catalog === "org"
      ? await withOrgQuery<{ id: string; sku: string }[]>(orgId, (database) =>
          database
            .select({ id: inventoryItems.id, sku: inventoryItems.sku })
            .from(inventoryItems)
            .where(
              and(
                eq(inventoryItems.orgId, orgId),
                inArray(inventoryItems.sku, skus)
              )
            )
        )
      : await withOrgQuery<{ id: string; sku: string }[]>(orgId, (database) =>
          database
            .select({
              id: clientInventoryItems.id,
              sku: clientInventoryItems.sku,
            })
            .from(clientInventoryItems)
            .where(
              and(
                eq(clientInventoryItems.orgId, orgId),
                eq(clientInventoryItems.clientCompanyId, clientCompanyId!),
                inArray(clientInventoryItems.sku, skus)
              )
            )
        );

  const map = new Map<string, { id: string; sku: string }>();
  for (const row of rows) {
    map.set(row.sku, row);
  }
  return map;
}

type Db = NonNullable<typeof db>;

function mutationForOp(
  database: Db,
  orgId: string,
  catalog: InventoryCsvCatalog,
  clientCompanyId: string | null,
  op: PlannedCsvImportOp
): BatchItem<"pg"> | null {
  if (op.kind === "skip") return null;

  if (op.kind === "insert") {
    const id = randomUUID();
    if (catalog === "org") {
      return database.insert(inventoryItems).values({
        id,
        orgId,
        sku: op.row.sku,
        name: op.row.name,
        totalQuantity: op.row.totalQuantity,
        warehouseLocation: op.row.warehouseLocation,
      });
    }
    return database.insert(clientInventoryItems).values({
      id,
      orgId,
      clientCompanyId: clientCompanyId!,
      sku: op.row.sku,
      name: op.row.name,
      totalQuantity: op.row.totalQuantity,
      warehouseLocation: op.row.warehouseLocation,
    });
  }

  if (catalog === "org") {
    return database
      .update(inventoryItems)
      .set({
        name: op.row.name,
        totalQuantity: op.row.totalQuantity,
        warehouseLocation: op.row.warehouseLocation,
      })
      .where(
        and(
          eq(inventoryItems.id, op.existingId),
          eq(inventoryItems.orgId, orgId)
        )
      );
  }
  return database
    .update(clientInventoryItems)
    .set({
      name: op.row.name,
      totalQuantity: op.row.totalQuantity,
      warehouseLocation: op.row.warehouseLocation,
    })
    .where(
      and(
        eq(clientInventoryItems.id, op.existingId),
        eq(clientInventoryItems.orgId, orgId)
      )
    );
}

async function requireOrgInventoryImport() {
  const session = await requireSession();
  const tags = await getSessionStaffTags(session);
  if (!canManageOrgInventory(session.user, tags)) {
    throw new Error("Forbidden");
  }
  if (!db) throw new Error("Database not configured");
  return session;
}

async function requireClientInventoryImport() {
  const session = await requireSession();
  const tags = await getSessionStaffTags(session);
  if (!canManageClientInventory(session.user, tags)) {
    throw new Error("Forbidden");
  }
  if (!db) throw new Error("Database not configured");
  return session;
}

function parseCatalog(formData: FormData): InventoryCsvCatalog {
  const raw = String(formData.get("catalog") ?? "org");
  return raw === "client" ? "client" : "org";
}

export async function previewInventoryCsvImport(
  formData: FormData
): Promise<InventoryCsvPreviewResult> {
  const catalog = parseCatalog(formData);
  if (catalog === "org") {
    await requireOrgInventoryImport();
  } else {
    await requireClientInventoryImport();
  }

  const csvText = await readCsvFromFormData(formData);
  const parsed = parseAndValidateInventoryCsv(csvText);
  return {
    validCount: parsed.validRows.length,
    errorCount: parsed.errors.length,
    errors: parsed.errors,
  };
}

export async function importInventoryCsv(
  formData: FormData
): Promise<InventoryCsvImportResult> {
  const catalog = parseCatalog(formData);
  const duplicateMode = parseDuplicateMode(formData.get("duplicateMode"));
  const clientCompanyId =
    (formData.get("clientCompanyId") as string | null)?.trim() || null;

  let session: Awaited<ReturnType<typeof requireOrgInventoryImport>>;
  if (catalog === "org") {
    session = await requireOrgInventoryImport();
  } else {
    session = await requireClientInventoryImport();
    if (!clientCompanyId) throw new Error("Client company is required");
    await assertClientCompanyInOrg(session.user.orgId, clientCompanyId);
  }

  const csvText = await readCsvFromFormData(formData);
  const parsed = parseAndValidateInventoryCsv(csvText);

  const preview: InventoryCsvPreviewResult = {
    validCount: parsed.validRows.length,
    errorCount: parsed.errors.length,
    errors: parsed.errors,
  };

  if (parsed.validRows.length === 0) {
    return { ...preview, created: 0, updated: 0, skipped: 0 };
  }

  const skus = parsed.validRows.map((r) => r.sku);
  const existingBySku = await loadExistingSkus(
    session.user.orgId,
    catalog,
    clientCompanyId,
    skus
  );
  const ops = planInventoryCsvImport(
    parsed.validRows,
    existingBySku,
    duplicateMode
  );

  let created = 0;
  let updated = 0;
  let skipped = 0;
  for (const op of ops) {
    if (op.kind === "insert") created++;
    else if (op.kind === "update") updated++;
    else skipped++;
  }

  const chunks = chunkArray(ops, INVENTORY_CSV_IMPORT_BATCH_SIZE);
  for (const chunk of chunks) {
    const queries = chunk
      .map((op) =>
        mutationForOp(db!, session.user.orgId, catalog, clientCompanyId, op)
      )
      .filter((m): m is BatchItem<"pg"> => m != null);
    if (queries.length === 0) continue;
    await withOrgQueries(session.user.orgId, (database) => {
      const built = chunk
        .map((op) =>
          mutationForOp(
            database,
            session.user.orgId,
            catalog,
            clientCompanyId,
            op
          )
        )
        .filter((m): m is BatchItem<"pg"> => m != null);
      return built as [BatchItem<"pg">, ...BatchItem<"pg">[]];
    });
  }

  const catalogLabel =
    catalog === "org" ? "equipment catalog" : "client inventory catalog";
  await withOrgQueries(session.user.orgId, (database) => [
    activityLogInsert(database, {
      orgId: session.user.orgId,
      userId: session.user.id,
      action: `Imported CSV into ${catalogLabel}: ${created} created, ${updated} updated, ${skipped} skipped (${preview.errorCount} row errors)`,
      entityType: catalog === "org" ? "inventory_item" : "client_inventory_item",
      metadata: {
        catalog,
        clientCompanyId,
        duplicateMode,
        created,
        updated,
        skipped,
        errorCount: preview.errorCount,
        validCount: preview.validCount,
      },
    }),
  ]);

  revalidatePath("/dashboard/inventory");
  if (catalog === "client") {
    revalidatePath("/portal");
  }

  return { ...preview, created, updated, skipped };
}