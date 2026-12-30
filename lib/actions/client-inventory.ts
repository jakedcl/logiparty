"use server";

import { randomUUID } from "crypto";
import { and, asc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { activityLogInsert } from "@/lib/activity/log";
import { canManageClientInventory } from "@/lib/auth/permissions";
import { clientOnlyActor, db, withOrgQueries, withOrgQuery } from "@/lib/db";
import {
  clientCompanies,
  clientInventoryItems,
  type ClientCompany,
  type ClientInventoryItem,
} from "@/lib/db/schema";
import { isRowInUseError } from "@/lib/db/row-in-use";
import { inventoryHref } from "@/lib/inventory/hub";
import { normalizeSku } from "@/lib/inventory/sku";
import { parseWarehouseLocation } from "@/lib/inventory/warehouse-location";
import {
  assertAllowedImageUpload,
  deleteJobObject,
  isStorageConfigured,
  putClientInventoryItemPhotoObject,
} from "@/lib/storage/r2";
import { readFormFile } from "@/lib/storage/direct-upload";
import { UploadRejectedError } from "@/lib/storage/upload-check";
import {
  getSessionClientCompany,
  getSessionStaffTags,
  requireSession,
} from "@/lib/org/context";

async function requireClientInventoryAccess() {
  const session = await requireSession();
  const tags = await getSessionStaffTags(session);
  if (!canManageClientInventory(session.user, tags)) {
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

async function assertCompanyInOrg(orgId: string, clientCompanyId: string) {
  const companies = await withOrgQuery<{ id: string }[]>(orgId, (database) =>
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
  if (!companies[0]) throw new Error("Client company not found");
}

function returnToClient(clientCompanyId?: string) {
  redirect(
    inventoryHref({
      tab: "client",
      companyId: clientCompanyId || undefined,
    })
  );
}

export type ClientInventoryItemRow = ClientInventoryItem & {
  photoUrl: string | null;
};

async function resolvePhotoUrl(storageKey: string | null): Promise<string | null> {
  if (!storageKey) return null;
  const { resolveObjectDownloadUrl } = await import(
    "@/lib/storage/resolve-object-url"
  );
  return resolveObjectDownloadUrl(storageKey);
}

async function getClientInventoryItemInOrg(
  orgId: string,
  itemId: string
): Promise<ClientInventoryItem | null> {
  const rows = await withOrgQuery<ClientInventoryItem[]>(orgId, (database) =>
    database
      .select()
      .from(clientInventoryItems)
      .where(
        and(
          eq(clientInventoryItems.id, itemId),
          eq(clientInventoryItems.orgId, orgId)
        )
      )
      .limit(1)
  );
  return rows[0] ?? null;
}

export async function createClientInventoryItem(formData: FormData) {
  const session = await requireClientInventoryAccess();

  const clientCompanyId = formData.get("clientCompanyId") as string;
  const sku = normalizeSku(String(formData.get("sku") ?? ""));
  const name = (formData.get("name") as string)?.trim();
  const description = (formData.get("description") as string)?.trim() || null;
  const totalQuantity = parseQuantity(formData.get("totalQuantity"));
  const warehouseLocation = parseWarehouseLocation(
    formData.get("warehouseLocation")
  );

  if (!clientCompanyId) throw new Error("Client company is required");
  if (!sku) throw new Error("SKU is required");
  if (!name) throw new Error("Name is required");

  await assertCompanyInOrg(session.user.orgId, clientCompanyId);

  const id = randomUUID();
  await withOrgQueries(session.user.orgId, (database) => [
    database.insert(clientInventoryItems).values({
      id,
      orgId: session.user.orgId,
      clientCompanyId,
      sku,
      name,
      description,
      totalQuantity,
      warehouseLocation,
    }),
    activityLogInsert(database, {
      orgId: session.user.orgId,
      userId: session.user.id,
      action: `Created client inventory "${name}"`,
      entityType: "client_inventory_item",
      entityId: id,
      metadata: { clientCompanyId, sku, name, totalQuantity },
    }),
  ]);

  revalidatePath("/dashboard/inventory");
  revalidatePath("/portal");
  returnToClient(clientCompanyId);
}

export async function updateClientInventoryItem(formData: FormData) {
  const session = await requireClientInventoryAccess();

  const id = formData.get("id") as string;
  const clientCompanyId = formData.get("clientCompanyId") as string;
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
      .update(clientInventoryItems)
      .set({ sku, name, description, totalQuantity, warehouseLocation })
      .where(
        and(
          eq(clientInventoryItems.id, id),
          eq(clientInventoryItems.orgId, session.user.orgId)
        )
      ),
    activityLogInsert(database, {
      orgId: session.user.orgId,
      userId: session.user.id,
      action: `Updated client inventory "${name}"`,
      entityType: "client_inventory_item",
      entityId: id,
      metadata: { clientCompanyId, sku, name, totalQuantity },
    }),
  ]);

  revalidatePath("/dashboard/inventory");
  revalidatePath("/portal");
  returnToClient(clientCompanyId || undefined);
}

export async function deleteClientInventoryItem(formData: FormData) {
  const session = await requireClientInventoryAccess();

  const id = formData.get("id") as string;
  const clientCompanyId = formData.get("clientCompanyId") as string;
  if (!id) throw new Error("Missing item id");

  const existing = await getClientInventoryItemInOrg(session.user.orgId, id);
  const photoKey = existing?.photoStorageKey ?? null;

  try {
    await withOrgQueries(session.user.orgId, (database) => [
      database
        .delete(clientInventoryItems)
        .where(
          and(
            eq(clientInventoryItems.id, id),
            eq(clientInventoryItems.orgId, session.user.orgId)
          )
        ),
      activityLogInsert(database, {
        orgId: session.user.orgId,
        userId: session.user.id,
        action: "Deleted client inventory item",
        entityType: "client_inventory_item",
        entityId: id,
        metadata: { clientCompanyId },
      }),
    ]);
  } catch (error) {
    if (!isRowInUseError(error)) throw error;
    redirect(
      inventoryHref({
        tab: "client",
        companyId: clientCompanyId || undefined,
        itemInUse: true,
      })
    );
  }

  if (photoKey && isStorageConfigured()) {
    try {
      await deleteJobObject(photoKey);
    } catch {
      // Best-effort; row is already deleted
    }
  }

  revalidatePath("/dashboard/inventory");
  revalidatePath("/portal");
  returnToClient(clientCompanyId || undefined);
}

/** Returns `error` for a photo the user can swap; anything else throws. */
export async function setClientInventoryItemPhoto(
  formData: FormData
): Promise<{ error: string } | void> {
  const session = await requireClientInventoryAccess();

  const id = formData.get("id") as string;
  const clientCompanyId = formData.get("clientCompanyId") as string;
  if (!id) throw new Error("Missing item id");
  if (!clientCompanyId) throw new Error("Client company is required");

  if (!isStorageConfigured()) {
    throw new Error("File storage is not configured");
  }

  const existing = await getClientInventoryItemInOrg(session.user.orgId, id);
  if (!existing || existing.clientCompanyId !== clientCompanyId) {
    throw new Error("Item not found");
  }

  let uploaded: Awaited<ReturnType<typeof putClientInventoryItemPhotoObject>>;
  try {
    const photo = await readFormFile(formData, "photo", session.user);
    if (!photo) return { error: "Choose an image to upload" };
    assertAllowedImageUpload(photo);
    uploaded = await putClientInventoryItemPhotoObject({
      orgId: session.user.orgId,
      clientCompanyId,
      itemId: id,
      file: photo,
    });
  } catch (error) {
    if (error instanceof UploadRejectedError) return { error: error.message };
    throw error;
  }

  const previousKey = existing.photoStorageKey;

  await withOrgQueries(session.user.orgId, (database) => [
    database
      .update(clientInventoryItems)
      .set({ photoStorageKey: uploaded.storageKey })
      .where(
        and(
          eq(clientInventoryItems.id, id),
          eq(clientInventoryItems.orgId, session.user.orgId)
        )
      ),
    activityLogInsert(database, {
      orgId: session.user.orgId,
      userId: session.user.id,
      action: `Updated catalog photo for "${existing.name}"`,
      entityType: "client_inventory_item",
      entityId: id,
      metadata: { clientCompanyId, sku: existing.sku },
    }),
  ]);

  if (previousKey && previousKey !== uploaded.storageKey) {
    try {
      await deleteJobObject(previousKey);
    } catch {
      // Best-effort cleanup of replaced object
    }
  }

  revalidatePath("/dashboard/inventory");
  revalidatePath("/portal");
  returnToClient(clientCompanyId);
}

export async function removeClientInventoryItemPhoto(formData: FormData) {
  const session = await requireClientInventoryAccess();

  const id = formData.get("id") as string;
  const clientCompanyId = formData.get("clientCompanyId") as string;
  if (!id) throw new Error("Missing item id");

  const existing = await getClientInventoryItemInOrg(session.user.orgId, id);
  if (!existing) throw new Error("Item not found");

  const previousKey = existing.photoStorageKey;

  await withOrgQueries(session.user.orgId, (database) => [
    database
      .update(clientInventoryItems)
      .set({ photoStorageKey: null })
      .where(
        and(
          eq(clientInventoryItems.id, id),
          eq(clientInventoryItems.orgId, session.user.orgId)
        )
      ),
    activityLogInsert(database, {
      orgId: session.user.orgId,
      userId: session.user.id,
      action: `Removed catalog photo for "${existing.name}"`,
      entityType: "client_inventory_item",
      entityId: id,
      metadata: { clientCompanyId },
    }),
  ]);

  if (previousKey && isStorageConfigured()) {
    try {
      await deleteJobObject(previousKey);
    } catch {
      // Best-effort
    }
  }

  revalidatePath("/dashboard/inventory");
  revalidatePath("/portal");
  returnToClient(clientCompanyId || undefined);
}

export async function listClientCompaniesForOrg(
  orgId: string
): Promise<ClientCompany[]> {
  const session = await requireClientInventoryAccess();
  if (session.user.orgId !== orgId) throw new Error("Forbidden");
  return withOrgQuery<ClientCompany[]>(orgId, (database) =>
    database
      .select()
      .from(clientCompanies)
      .where(eq(clientCompanies.orgId, orgId))
      .orderBy(asc(clientCompanies.name))
  );
}

export async function listClientInventoryItems(
  orgId: string,
  clientCompanyId?: string
): Promise<ClientInventoryItemRow[]> {
  const session = await requireSession();
  if (!db) return [];
  if (session.user.orgId !== orgId) throw new Error("Forbidden");

  let companyId = clientCompanyId;
  if (session.user.isClient) {
    const company = await getSessionClientCompany(session);
    if (!company) return [];
    companyId = company.id;
  } else {
    const tags = await getSessionStaffTags(session);
    if (!canManageClientInventory(session.user, tags)) {
      throw new Error("Forbidden");
    }
  }

  const filters = [eq(clientInventoryItems.orgId, orgId)];
  if (companyId) {
    filters.push(eq(clientInventoryItems.clientCompanyId, companyId));
  }
  const actor = session.user.isClient
    ? clientOnlyActor(session.user, companyId)
    : undefined;
  const items = await withOrgQuery<ClientInventoryItem[]>(
    orgId,
    (database) =>
      database
        .select()
        .from(clientInventoryItems)
        .where(and(...filters))
        .orderBy(asc(clientInventoryItems.name)),
    actor
  );

  return Promise.all(
    items.map(async (item) => ({
      ...item,
      photoUrl: await resolvePhotoUrl(item.photoStorageKey),
    }))
  );
}
