"use server";

import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { activityLogInsert } from "@/lib/activity/log";
import { canManageCommercial } from "@/lib/auth/permissions";
import { allocateDocumentNumber } from "@/lib/commercial/allocate-number";
import {
  buildHandlingInvoiceLine,
  computeHandlingChargeCents,
  hasHandlingRateConfigured,
  type ClientHandlingRates,
} from "@/lib/commercial/handling-billing";
import { computeCommercialTotals } from "@/lib/commercial/money";
import { loadOrganization } from "@/lib/org/organization";
import { getOrgTimeZone } from "@/lib/org/time-zone";
import { requireSession } from "@/lib/org/context";
import { withOrgQueries, withOrgQuery } from "@/lib/db";
import {
  clientCompanies,
  clientCompanyStorageRates,
  clientInventoryItems,
  clientInventoryReceipts,
  invoiceLines,
  invoices,
} from "@/lib/db/schema";
import { getEffectiveNow } from "@/lib/time/effective-now";
import { addDaysToDateKey, dateKeyIn } from "@/lib/time/zone";

async function requireCommercial() {
  const session = await requireSession();
  if (!canManageCommercial(session.user)) throw new Error("Forbidden");
  return session;
}

async function loadHandlingRatesForClient(
  orgId: string,
  clientCompanyId: string
): Promise<ClientHandlingRates> {
  const [row] = await withOrgQuery<
    (typeof clientCompanyStorageRates.$inferSelect)[]
  >(orgId, (db) =>
    db
      .select()
      .from(clientCompanyStorageRates)
      .where(
        and(
          eq(clientCompanyStorageRates.orgId, orgId),
          eq(clientCompanyStorageRates.clientCompanyId, clientCompanyId)
        )
      )
      .limit(1)
  );
  return {
    handlingPerReceiptCents: row?.handlingPerReceiptCents ?? 0,
    handlingPerPieceCents: row?.handlingPerPieceCents ?? 0,
  };
}

async function findOrCreateDraftInvoiceForClient(
  orgId: string,
  clientCompanyId: string,
  createdBy: string
): Promise<string> {
  const existing = await withOrgQuery<{ id: string }[]>(orgId, (db) =>
    db
      .select({ id: invoices.id })
      .from(invoices)
      .where(
        and(
          eq(invoices.orgId, orgId),
          eq(invoices.clientCompanyId, clientCompanyId),
          eq(invoices.status, "draft")
        )
      )
      .orderBy(desc(invoices.updatedAt))
      .limit(1)
  );
  if (existing[0]?.id) return existing[0].id;

  const org = await loadOrganization(orgId);
  if (!org) throw new Error("Org not found");

  const now = await getEffectiveNow();
  const issueDate = dateKeyIn(now, org.timeZone);
  const invoiceId = crypto.randomUUID();
  const invoiceNumber = await allocateDocumentNumber(orgId, "invoice");

  await withOrgQuery(orgId, (db) =>
    db.insert(invoices).values({
      id: invoiceId,
      orgId,
      clientCompanyId,
      invoiceNumber,
      status: "draft",
      issueDate,
      dueDate: addDaysToDateKey(issueDate, org.paymentTermsDays),
      subtotalCents: 0,
      taxCents: 0,
      totalCents: 0,
      notesInternal: "Draft for warehouse handling / receiving fees.",
      createdBy,
      createdAt: now,
      updatedAt: now,
    })
  );
  return invoiceId;
}

async function recalcDraftInvoice(orgId: string, invoiceId: string) {
  const org = await loadOrganization(orgId);
  if (!org) throw new Error("Org not found");
  const lines = await withOrgQuery<(typeof invoiceLines.$inferSelect)[]>(
    orgId,
    (db) =>
      db
        .select()
        .from(invoiceLines)
        .where(eq(invoiceLines.invoiceId, invoiceId))
  );
  const totals = computeCommercialTotals({
    lines: lines.map((l) => ({
      lineTotalCents: l.lineTotalCents,
      taxable: l.taxable,
      kind: l.kind,
    })),
    defaultTaxRateBps: org.defaultTaxRateBps,
  });
  const updatedAt = await getEffectiveNow();
  await withOrgQuery(orgId, (db) =>
    db
      .update(invoices)
      .set({
        subtotalCents: totals.subtotalCents,
        taxCents: totals.taxCents,
        totalCents: totals.totalCents,
        updatedAt,
      })
      .where(eq(invoices.id, invoiceId))
  );
}

export type UnbilledHandlingReceiptRow = {
  id: string;
  createdAt: Date;
  itemSku: string;
  itemName: string;
  quantityReceived: number;
  chargeCents: number;
};

export async function listUnbilledHandlingReceipts(
  orgId: string,
  clientCompanyId: string,
  limit = 50
): Promise<UnbilledHandlingReceiptRow[]> {
  const session = await requireCommercial();
  if (session.user.orgId !== orgId) throw new Error("Forbidden");

  const rates = await loadHandlingRatesForClient(orgId, clientCompanyId);
  if (!hasHandlingRateConfigured(rates)) return [];

  const rows = await withOrgQuery<
    Array<{
      id: string;
      createdAt: Date;
      quantityReceived: number;
      itemSku: string;
      itemName: string;
    }>
  >(orgId, (db) =>
    db
      .select({
        id: clientInventoryReceipts.id,
        createdAt: clientInventoryReceipts.createdAt,
        quantityReceived: clientInventoryReceipts.quantityReceived,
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
          eq(clientInventoryReceipts.clientCompanyId, clientCompanyId),
          isNull(clientInventoryReceipts.handlingInvoiceLineId)
        )
      )
      .orderBy(desc(clientInventoryReceipts.createdAt))
      .limit(limit)
  );

  return rows
    .map((r) => ({
      id: r.id,
      createdAt: r.createdAt,
      itemSku: r.itemSku,
      itemName: r.itemName,
      quantityReceived: r.quantityReceived,
      chargeCents: computeHandlingChargeCents(rates, r.quantityReceived),
    }))
    .filter((r) => r.chargeCents > 0);
}

export type AddHandlingResult = {
  invoiceId: string;
  linesAdded: number;
};

export async function addHandlingToDraftInvoice(
  orgId: string,
  clientCompanyId: string,
  receiptIds: string[]
): Promise<AddHandlingResult> {
  const session = await requireCommercial();
  if (session.user.orgId !== orgId) throw new Error("Forbidden");
  if (receiptIds.length === 0) throw new Error("Select at least one receipt");

  const [company] = await withOrgQuery<{ id: string }[]>(orgId, (db) =>
    db
      .select({ id: clientCompanies.id })
      .from(clientCompanies)
      .where(
        and(
          eq(clientCompanies.orgId, orgId),
          eq(clientCompanies.id, clientCompanyId)
        )
      )
      .limit(1)
  );
  if (!company) throw new Error("Client not found");

  const rates = await loadHandlingRatesForClient(orgId, clientCompanyId);
  if (!hasHandlingRateConfigured(rates)) {
    throw new Error("Configure handling rates for this client first");
  }

  const receipts = await withOrgQuery<
    Array<{
      id: string;
      createdAt: Date;
      quantityReceived: number;
      itemSku: string;
      itemName: string;
      handlingInvoiceLineId: string | null;
    }>
  >(orgId, (db) =>
    db
      .select({
        id: clientInventoryReceipts.id,
        createdAt: clientInventoryReceipts.createdAt,
        quantityReceived: clientInventoryReceipts.quantityReceived,
        handlingInvoiceLineId: clientInventoryReceipts.handlingInvoiceLineId,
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
          eq(clientInventoryReceipts.clientCompanyId, clientCompanyId),
          inArray(clientInventoryReceipts.id, receiptIds)
        )
      )
  );

  if (receipts.length !== receiptIds.length) {
    throw new Error("One or more receipts were not found");
  }
  const alreadyBilled = receipts.filter((r) => r.handlingInvoiceLineId);
  if (alreadyBilled.length > 0) {
    throw new Error("One or more receipts are already on an invoice");
  }

  const timeZone = await getOrgTimeZone(orgId);
  const lineDrafts = receipts
    .map((r) => ({
      receiptId: r.id,
      draft: buildHandlingInvoiceLine({
        receiptCreatedAt: r.createdAt,
        itemSku: r.itemSku,
        itemName: r.itemName,
        quantityReceived: r.quantityReceived,
        rates,
        timeZone,
      }),
    }))
    .filter((x): x is { receiptId: string; draft: NonNullable<typeof x.draft> } =>
      Boolean(x.draft)
    );

  if (lineDrafts.length === 0) {
    throw new Error("No handling charge for the selected receipts");
  }

  const invoiceId = await findOrCreateDraftInvoiceForClient(
    orgId,
    clientCompanyId,
    session.user.id
  );

  const existingLines = await withOrgQuery<
    (typeof invoiceLines.$inferSelect)[]
  >(orgId, (db) =>
    db
      .select()
      .from(invoiceLines)
      .where(
        and(eq(invoiceLines.invoiceId, invoiceId), eq(invoiceLines.orgId, orgId))
      )
  );
  let maxSort = existingLines.reduce((m, l) => Math.max(m, l.sortOrder), -1);

  const inserts: (typeof invoiceLines.$inferInsert)[] = lineDrafts.map(
    ({ draft }) => {
      maxSort += 1;
      return {
        id: crypto.randomUUID(),
        orgId,
        invoiceId,
        sortOrder: maxSort,
        kind: draft.kind,
        description: draft.description,
        quantity: draft.quantity,
        unit: draft.unit,
        unitPriceCents: draft.unitPriceCents,
        lineTotalCents: draft.lineTotalCents,
        taxable: draft.taxable,
      };
    }
  );

  await withOrgQueries(orgId, (db) => {
    const batch: BatchItem<"pg">[] = [
      db.insert(invoiceLines).values(inserts),
    ];
    for (let i = 0; i < lineDrafts.length; i++) {
      const receiptId = lineDrafts[i]!.receiptId;
      const lineId = inserts[i]!.id!;
      batch.push(
        db
          .update(clientInventoryReceipts)
          .set({ handlingInvoiceLineId: lineId })
          .where(
            and(
              eq(clientInventoryReceipts.id, receiptId),
              eq(clientInventoryReceipts.orgId, orgId),
              isNull(clientInventoryReceipts.handlingInvoiceLineId)
            )
          )
      );
    }
    batch.push(
      activityLogInsert(db, {
        orgId,
        userId: session.user.id,
        action: "handling_fees_added_to_draft_invoice",
        entityType: "invoice",
        entityId: invoiceId,
        metadata: {
          clientCompanyId,
          receiptIds: lineDrafts.map((l) => l.receiptId),
          lineCount: lineDrafts.length,
        },
      })
    );
    return batch as [BatchItem<"pg">, ...BatchItem<"pg">[]];
  });

  await recalcDraftInvoice(orgId, invoiceId);

  revalidatePath("/dashboard/inventory");
  revalidatePath("/dashboard/invoices/storage");
  revalidatePath("/dashboard/invoices");
  revalidatePath(`/dashboard/invoices/${invoiceId}`);

  return { invoiceId, linesAdded: lineDrafts.length };
}

export async function addHandlingToDraftInvoiceForm(formData: FormData) {
  const orgId = String(formData.get("orgId") ?? "");
  const clientCompanyId = String(formData.get("clientCompanyId") ?? "");
  const receiptIds = formData
    .getAll("receiptId")
    .map((v) => String(v))
    .filter(Boolean);
  const result = await addHandlingToDraftInvoice(
    orgId,
    clientCompanyId,
    receiptIds
  );
  redirect(`/dashboard/invoices/${result.invoiceId}`);
}

export async function addSingleReceiptHandlingToInvoice(
  orgId: string,
  receiptId: string
) {
  const session = await requireCommercial();
  if (session.user.orgId !== orgId) throw new Error("Forbidden");

  const [receipt] = await withOrgQuery<{ clientCompanyId: string }[]>(orgId, (db) =>
    db
      .select({ clientCompanyId: clientInventoryReceipts.clientCompanyId })
      .from(clientInventoryReceipts)
      .where(
        and(
          eq(clientInventoryReceipts.orgId, orgId),
          eq(clientInventoryReceipts.id, receiptId)
        )
      )
      .limit(1)
  );
  if (!receipt) throw new Error("Receipt not found");

  return addHandlingToDraftInvoice(orgId, receipt.clientCompanyId, [receiptId]);
}