"use server";

import { randomUUID } from "crypto";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { displayEmailForUi } from "@/lib/demo/display-email";
import { inventoryHref } from "@/lib/inventory/hub";
import { activityLogInsert } from "@/lib/activity/log";
import { canManageClientInventory } from "@/lib/auth/permissions";
import { clientOnlyActor, db, withOrgQueries, withOrgQuery } from "@/lib/db";
import {
  clientCompanies,
  clientInventoryItems,
  clientInventoryReceiptPhotos,
  clientInventoryReceipts,
  type ClientInventoryReceipt,
  invoiceLines,
  users,
} from "@/lib/db/schema";
import { normalizeSku } from "@/lib/inventory/sku";
import {
  getSessionClientCompany,
  getSessionStaffTags,
  requireSession,
} from "@/lib/org/context";
import { readFormFile } from "@/lib/storage/direct-upload";
import { putReceivingPhotoObject } from "@/lib/storage/r2";
import {
  readCheckedUpload,
  UploadRejectedError,
} from "@/lib/storage/upload-check";

const MAX_PHOTOS = 3;

async function requireClientInventoryAccess() {
  const session = await requireSession();
  const tags = await getSessionStaffTags(session);
  if (!canManageClientInventory(session.user, tags)) {
    throw new Error("Forbidden");
  }
  if (!db) throw new Error("Database not configured");
  return session;
}

function parsePositiveQuantity(raw: FormDataEntryValue | null): number {
  const n = Number.parseInt(String(raw ?? ""), 10);
  if (!Number.isFinite(n) || n < 1) {
    throw new Error("Quantity must be at least 1");
  }
  return n;
}

function parseOptionalWeight(raw: FormDataEntryValue | null): string | null {
  const text = String(raw ?? "").trim();
  if (!text) return null;
  const n = Number.parseFloat(text);
  if (!Number.isFinite(n) || n < 0) {
    throw new Error("Weight must be a non-negative number");
  }
  return n.toFixed(2);
}

async function collectPhotoFiles(
  formData: FormData,
  user: { id: string; orgId: string }
): Promise<File[]> {
  const files: File[] = [];
  for (const key of ["photo1", "photo2", "photo3"]) {
    const photo = await readFormFile(formData, key, user);
    if (photo) {
      // Check them all before storing any, so one bad photo leaves nothing behind.
      await readCheckedUpload(photo);
      files.push(photo);
    }
  }
  if (files.length === 0) {
    throw new UploadRejectedError("Upload at least one photo of the inbound shipment");
  }
  if (files.length > MAX_PHOTOS) {
    throw new Error(`At most ${MAX_PHOTOS} photos allowed`);
  }
  return files;
}

function displayName(u: {
  firstName: string | null;
  lastName: string | null;
  email: string;
}): string {
  const name = [u.firstName, u.lastName].filter(Boolean).join(" ").trim();
  return name || displayEmailForUi(u.email);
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

export type ClientInventoryReceiptView = ClientInventoryReceipt & {
  itemSku: string;
  itemName: string;
  receivedByName: string;
  handlingInvoiceId: string | null;
  photos: Array<{
    id: string;
    fileName: string;
    downloadUrl: string | null;
  }>;
};

export async function listClientInventoryReceipts(
  orgId: string,
  clientCompanyId: string,
  limit = 50
): Promise<ClientInventoryReceiptView[]> {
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

  const actor = session.user.isClient
    ? clientOnlyActor(session.user, companyId)
    : undefined;
  const forClientPortal = Boolean(session.user.isClient);

  const rows = await withOrgQuery<
    Array<{
      receipt: typeof clientInventoryReceipts.$inferSelect;
      itemSku: string;
      itemName: string;
    }>
  >(
    orgId,
    (database) =>
      database
        .select({
          receipt: clientInventoryReceipts,
          itemSku: clientInventoryItems.sku,
          itemName: clientInventoryItems.name,
        })
        .from(clientInventoryReceipts)
        .innerJoin(
          clientInventoryItems,
          eq(
            clientInventoryItems.id,
            clientInventoryReceipts.clientInventoryItemId
          )
        )
        .where(
          and(
            eq(clientInventoryReceipts.orgId, orgId),
            eq(clientInventoryReceipts.clientCompanyId, companyId)
          )
        )
        .orderBy(desc(clientInventoryReceipts.createdAt))
        .limit(limit),
    actor
  );

  const receiptIds = rows.map((r) => r.receipt.id);
  if (receiptIds.length === 0) return [];

  const handlingLineIds = [
    ...new Set(
      rows
        .map((r) => r.receipt.handlingInvoiceLineId)
        .filter((id): id is string => Boolean(id))
    ),
  ];
  const invoiceIdByLineId = new Map<string, string>();
  if (!forClientPortal && handlingLineIds.length > 0) {
    const lineRows = await withOrgQuery<
      { id: string; invoiceId: string }[]
    >(orgId, (database) =>
      database
        .select({
          id: invoiceLines.id,
          invoiceId: invoiceLines.invoiceId,
        })
        .from(invoiceLines)
        .where(
          and(
            eq(invoiceLines.orgId, orgId),
            inArray(invoiceLines.id, handlingLineIds)
          )
        ),
      actor
    );
    for (const line of lineRows) {
      invoiceIdByLineId.set(line.id, line.invoiceId);
    }
  }

  const receiverIds = [
    ...new Set(rows.map((r) => r.receipt.receivedByUserId)),
  ];
  const receivers =
    forClientPortal || receiverIds.length === 0
      ? []
      : await db
          .select({
            id: users.id,
            firstName: users.firstName,
            lastName: users.lastName,
            email: users.email,
          })
          .from(users)
          .where(inArray(users.id, receiverIds));
  const receiverById = new Map(receivers.map((u) => [u.id, u]));

  const photoRows = await withOrgQuery<
    (typeof clientInventoryReceiptPhotos.$inferSelect)[]
  >(
    orgId,
    (database) =>
      database
        .select()
        .from(clientInventoryReceiptPhotos)
        .where(
          and(
            eq(clientInventoryReceiptPhotos.orgId, orgId),
            inArray(clientInventoryReceiptPhotos.receiptId, receiptIds)
          )
        )
        .orderBy(asc(clientInventoryReceiptPhotos.createdAt)),
    actor
  );

  const photosByReceipt = new Map<
    string,
    (typeof clientInventoryReceiptPhotos.$inferSelect)[]
  >();
  for (const photo of photoRows) {
    const list = photosByReceipt.get(photo.receiptId) ?? [];
    list.push(photo);
    photosByReceipt.set(photo.receiptId, list);
  }

  return Promise.all(
    rows.map(async (row) => {
      const photos = photosByReceipt.get(row.receipt.id) ?? [];
      const resolved = await Promise.all(
        photos.map(async (p) => {
          let downloadUrl: string | null = null;
          try {
            const { resolveObjectDownloadUrl } = await import(
              "@/lib/storage/resolve-object-url"
            );
            downloadUrl = await resolveObjectDownloadUrl(p.storageKey);
          } catch {
            downloadUrl = null;
          }
          return {
            id: p.id,
            fileName: p.fileName,
            downloadUrl,
          };
        })
      );
      const receiver = receiverById.get(row.receipt.receivedByUserId);
      return {
        ...row.receipt,
        itemSku: row.itemSku,
        itemName: row.itemName,
        receivedByName:
          forClientPortal
            ? ""
            : receiver
              ? displayName(receiver)
              : "Unknown user",
        handlingInvoiceId:
          forClientPortal || !row.receipt.handlingInvoiceLineId
            ? null
            : (invoiceIdByLineId.get(row.receipt.handlingInvoiceLineId) ?? null),
        photos: resolved,
      };
    })
  );
}

/** Returns `error` for a photo the user can swap; anything else throws. */
export async function receiveClientInventory(
  formData: FormData
): Promise<{ error: string } | void> {
  const session = await requireClientInventoryAccess();

  const clientCompanyId = formData.get("clientCompanyId") as string;
  if (!clientCompanyId) throw new Error("Client company is required");
  await assertCompanyInOrg(session.user.orgId, clientCompanyId);

  const existingItemId = String(formData.get("clientInventoryItemId") ?? "").trim();
  const newSku = normalizeSku(String(formData.get("newSku") ?? ""));
  const newName = (formData.get("newName") as string)?.trim() ?? "";
  const newDescription =
    (formData.get("newDescription") as string)?.trim() || null;

  const quantityReceived = parsePositiveQuantity(formData.get("quantityReceived"));
  const carrier = (formData.get("carrier") as string)?.trim() || null;
  const conditionNotes =
    (formData.get("conditionNotes") as string)?.trim() || null;
  const weightLbs = parseOptionalWeight(formData.get("weightLbs"));
  let photoFiles: File[];
  try {
    photoFiles = await collectPhotoFiles(formData, session.user);
  } catch (error) {
    if (error instanceof UploadRejectedError) return { error: error.message };
    throw error;
  }

  let itemId = existingItemId;
  let itemSku = "";
  let itemName = "";
  let createItem = false;

  if (itemId) {
    const items = await withOrgQuery<
      { id: string; sku: string; name: string; clientCompanyId: string }[]
    >(session.user.orgId, (database) =>
      database
        .select({
          id: clientInventoryItems.id,
          sku: clientInventoryItems.sku,
          name: clientInventoryItems.name,
          clientCompanyId: clientInventoryItems.clientCompanyId,
        })
        .from(clientInventoryItems)
        .where(
          and(
            eq(clientInventoryItems.id, itemId),
            eq(clientInventoryItems.orgId, session.user.orgId)
          )
        )
        .limit(1)
    );
    const item = items[0];
    if (!item || item.clientCompanyId !== clientCompanyId) {
      throw new Error("Inventory item not found for this client");
    }
    itemSku = item.sku;
    itemName = item.name;
  } else if (newSku && newName) {
    createItem = true;
    itemId = randomUUID();
    itemSku = newSku;
    itemName = newName;
  } else {
    throw new Error("Choose an existing item or enter SKU and name for a new one");
  }

  const receiptId = randomUUID();
  const photoInserts: Array<{
    id: string;
    storageKey: string;
    fileName: string;
    size: number;
    mimeType: string;
  }> = [];

  for (const file of photoFiles) {
    const photoId = randomUUID();
    const stored = await putReceivingPhotoObject({
      orgId: session.user.orgId,
      receiptId,
      photoId,
      file,
    });
    photoInserts.push({
      id: photoId,
      storageKey: stored.storageKey,
      fileName: file.name.slice(0, 200),
      size: stored.size,
      mimeType: stored.mimeType,
    });
  }

  await withOrgQueries(session.user.orgId, (database) => {
    const batch: BatchItem<"pg">[] = [];
    if (createItem) {
      batch.push(
        database.insert(clientInventoryItems).values({
          id: itemId,
          orgId: session.user.orgId,
          clientCompanyId,
          sku: itemSku,
          name: itemName,
          description: newDescription,
          totalQuantity: 0,
        })
      );
    }
    batch.push(
      database.insert(clientInventoryReceipts).values({
        id: receiptId,
        orgId: session.user.orgId,
        clientCompanyId,
        clientInventoryItemId: itemId,
        quantityReceived,
        carrier,
        conditionNotes,
        weightLbs,
        receivedByUserId: session.user.id,
      }),
      database
        .update(clientInventoryItems)
        .set({
          totalQuantity: sql`${clientInventoryItems.totalQuantity} + ${quantityReceived}`,
        })
        .where(
          and(
            eq(clientInventoryItems.id, itemId),
            eq(clientInventoryItems.orgId, session.user.orgId)
          )
        )
    );
    for (const photo of photoInserts) {
      batch.push(
        database.insert(clientInventoryReceiptPhotos).values({
          id: photo.id,
          orgId: session.user.orgId,
          receiptId,
          fileName: photo.fileName,
          storageKey: photo.storageKey,
          fileSizeBytes: photo.size,
          mimeType: photo.mimeType,
        })
      );
    }
    batch.push(
      activityLogInsert(database, {
        orgId: session.user.orgId,
        userId: session.user.id,
        action: `Received ${quantityReceived} unit${quantityReceived === 1 ? "" : "s"} of "${itemName}"`,
        entityType: "client_inventory_receipt",
        entityId: receiptId,
        isClientVisible: true,
        metadata: {
          clientCompanyId,
          clientInventoryItemId: itemId,
          sku: itemSku,
          quantityReceived,
          carrier,
          conditionNotes,
          weightLbs,
          photoCount: photoInserts.length,
        },
      })
    );
    return batch as [BatchItem<"pg">, ...BatchItem<"pg">[]];
  });

  revalidatePath("/dashboard/inventory");
  revalidatePath("/portal/inventory");
  redirect(inventoryHref({ tab: "client", companyId: clientCompanyId }));
}