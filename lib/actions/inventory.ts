"use server";

import { randomUUID } from "crypto";
import { and, asc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { activityLogInsert } from "@/lib/activity/log";
import { canManageOrgInventory } from "@/lib/auth/permissions";
import { db, withOrgQueries, withOrgQuery } from "@/lib/db";
import { inventoryItems, type InventoryItem } from "@/lib/db/schema";
import { isRowInUseError } from "@/lib/db/row-in-use";
import { inventoryHref } from "@/lib/inventory/hub";
import { normalizeSku } from "@/lib/inventory/sku";
import { parseWarehouseLocation } from "@/lib/inventory/warehouse-location";
import { getSessionStaffTags, requireSession } from "@/lib/org/context";

async function requireInventoryAccess() {
  const session = await requireSession();
  const tags = await getSessionStaffTags(session);
  if (!canManageOrgInventory(session.user, tags)) {
    throw new Error("Forbidden");
  }
  if (!db) throw new Error("Database not configured");
  return session;
}

function parseQuantity(raw: FormDataEntryValue | null): number {
  const n = Number.parseInt(String(raw ?? ""), 10);
  if (!Number.isFinite(n) || n < 0) {
    throw new Error("Quantity must be a non-negative integer");
  }
  return n;
}

function returnToEquipment() {
  redirect(inventoryHref({ tab: "equipment" }));
}

export async function createOrgInventoryItem(formData: FormData) {
  const session = await requireInventoryAccess();

  const sku = normalizeSku(String(formData.get("sku") ?? ""));
  const name = (formData.get("name") as string)?.trim();
  const description = (formData.get("description") as string)?.trim() || null;
  const totalQuantity = parseQuantity(formData.get("totalQuantity"));
  const warehouseLocation = parseWarehouseLocation(
    formData.get("warehouseLocation")
  );

  if (!sku) throw new Error("SKU is required");
  if (!name) throw new Error("Name is required");

  const id = randomUUID();
  await withOrgQueries(session.user.orgId, (database) => [
    database.insert(inventoryItems).values({
      id,
      orgId: session.user.orgId,
      sku,
      name,
      description,
      totalQuantity,
      warehouseLocation,
    }),
    activityLogInsert(database, {
      orgId: session.user.orgId,
      userId: session.user.id,
      action: `Created our inventory item "${name}"`,
      entityType: "inventory_item",
      entityId: id,
      metadata: { sku, name, totalQuantity },
    }),
  ]);

  revalidatePath("/dashboard/inventory");
  returnToEquipment();
}

export async function updateOrgInventoryItem(formData: FormData) {
  const session = await requireInventoryAccess();

  const id = formData.get("id") as string;
  if (!id) throw new Error("Missing item id");

  const sku = normalizeSku(String(formData.get("sku") ?? ""));
  const name = (formData.get("name") as string)?.trim();
  const description = (formData.get("description") as string)?.trim() || null;
  const totalQuantity = parseQuantity(formData.get("totalQuantity"));
  const warehouseLocation = parseWarehouseLocation(
    formData.get("warehouseLocation")
  );

  if (!sku) throw new Error("SKU is required");
  if (!name) throw new Error("Name is required");

  await withOrgQueries(session.user.orgId, (database) => [
    database
      .update(inventoryItems)
      .set({ sku, name, description, totalQuantity, warehouseLocation })
      .where(
        and(
          eq(inventoryItems.id, id),
          eq(inventoryItems.orgId, session.user.orgId)
        )
      ),
    activityLogInsert(database, {
      orgId: session.user.orgId,
      userId: session.user.id,
      action: `Updated our inventory item "${name}"`,
      entityType: "inventory_item",
      entityId: id,
      metadata: { sku, name, totalQuantity },
    }),
  ]);

  revalidatePath("/dashboard/inventory");
  returnToEquipment();
}

export async function deleteOrgInventoryItem(formData: FormData) {
  const session = await requireInventoryAccess();

  const id = formData.get("id") as string;
  if (!id) throw new Error("Missing item id");

  try {
    await withOrgQueries(session.user.orgId, (database) => [
      database
        .delete(inventoryItems)
        .where(
          and(
            eq(inventoryItems.id, id),
            eq(inventoryItems.orgId, session.user.orgId)
          )
        ),
      activityLogInsert(database, {
        orgId: session.user.orgId,
        userId: session.user.id,
        action: "Deleted our inventory item",
        entityType: "inventory_item",
        entityId: id,
      }),
    ]);
  } catch (error) {
    if (!isRowInUseError(error)) throw error;
    redirect(inventoryHref({ tab: "equipment", itemInUse: true }));
  }

  revalidatePath("/dashboard/inventory");
  returnToEquipment();
}

export async function listOrgInventoryItems(
  orgId: string
): Promise<InventoryItem[]> {
  const session = await requireInventoryAccess();
  if (session.user.orgId !== orgId) throw new Error("Forbidden");
  return withOrgQuery<InventoryItem[]>(orgId, (database) =>
    database
      .select()
      .from(inventoryItems)
      .where(eq(inventoryItems.orgId, orgId))
      .orderBy(asc(inventoryItems.name))
  );
}
