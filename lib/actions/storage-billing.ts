"use server";

import { and, asc, eq, sum } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { activityLogInsert } from "@/lib/activity/log";
import { canManageCommercial } from "@/lib/auth/permissions";
import { allocateDocumentNumber } from "@/lib/commercial/allocate-number";
import {
  computeCommercialTotals,
  parseDollarsToCents,
} from "@/lib/commercial/money";
import {
  buildStorageInvoiceLines,
  computeStorageChargeCents,
  formatStorageBillingMonthLabel,
  hasStorageRateConfigured,
  parseStorageBillingMonth,
  storageBillingIssueDate,
  type ClientStorageRates,
} from "@/lib/commercial/storage-billing";
import { hasHandlingRateConfigured } from "@/lib/commercial/handling-billing";
import { loadOrganization } from "@/lib/org/organization";
import { requireSession } from "@/lib/org/context";
import { withOrgQueries, withOrgQuery } from "@/lib/db";
import {
  clientCompanies,
  clientCompanyStorageRates,
  clientInventoryItems,
  invoiceLines,
  invoices,
  storageBillingRuns,
} from "@/lib/db/schema";
import { getEffectiveNow } from "@/lib/time/effective-now";
import { dateKeyIn } from "@/lib/time/zone";

async function requireCommercial() {
  const session = await requireSession();
  if (!canManageCommercial(session.user)) throw new Error("Forbidden");
  return session;
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: string }).code === "23505"
  );
}

async function storedUnitCountForClient(
  orgId: string,
  clientCompanyId: string
): Promise<number> {
  const [row] = await withOrgQuery<{ total: string | null }[]>(orgId, (db) =>
    db
      .select({
        total: sum(clientInventoryItems.totalQuantity),
      })
      .from(clientInventoryItems)
      .where(
        and(
          eq(clientInventoryItems.orgId, orgId),
          eq(clientInventoryItems.clientCompanyId, clientCompanyId)
        )
      )
  );
  return Number(row?.total ?? 0);
}

export type StorageBillingCandidateRow = {
  clientCompanyId: string;
  clientName: string;
  monthlyFlatCents: number;
  monthlyPerUnitCents: number;
  handlingPerReceiptCents: number;
  handlingPerPieceCents: number;
  storedUnitCount: number;
  chargeCents: number;
  hasRates: boolean;
  hasHandlingRates: boolean;
  existingInvoiceId: string | null;
};

export async function listStorageBillingCandidates(
  orgId: string,
  storageBillingMonth: string
): Promise<StorageBillingCandidateRow[]> {
  const session = await requireCommercial();
  if (session.user.orgId !== orgId) throw new Error("Forbidden");
  const month = parseStorageBillingMonth(storageBillingMonth);
  if (!month) throw new Error("Invalid billing month (use YYYY-MM)");

  const companies = await withOrgQuery<
    { id: string; name: string }[]
  >(orgId, (db) =>
    db
      .select({ id: clientCompanies.id, name: clientCompanies.name })
      .from(clientCompanies)
      .where(eq(clientCompanies.orgId, orgId))
      .orderBy(asc(clientCompanies.name))
  );

  const ratesRows = await withOrgQuery<
    (typeof clientCompanyStorageRates.$inferSelect)[]
  >(orgId, (db) =>
    db
      .select()
      .from(clientCompanyStorageRates)
      .where(eq(clientCompanyStorageRates.orgId, orgId))
  );
  const ratesByClient = new Map(
    ratesRows.map((r) => [r.clientCompanyId, r])
  );

  const runs = await withOrgQuery<
    { clientCompanyId: string; invoiceId: string }[]
  >(orgId, (db) =>
    db
      .select({
        clientCompanyId: storageBillingRuns.clientCompanyId,
        invoiceId: storageBillingRuns.invoiceId,
      })
      .from(storageBillingRuns)
      .where(
        and(
          eq(storageBillingRuns.orgId, orgId),
          eq(storageBillingRuns.storageBillingMonth, month)
        )
      )
  );
  const invoiceByClient = new Map(
    runs.map((r) => [r.clientCompanyId, r.invoiceId])
  );

  const qtyRows = await withOrgQuery<
    { clientCompanyId: string; total: string | null }[]
  >(orgId, (db) =>
    db
      .select({
        clientCompanyId: clientInventoryItems.clientCompanyId,
        total: sum(clientInventoryItems.totalQuantity),
      })
      .from(clientInventoryItems)
      .where(eq(clientInventoryItems.orgId, orgId))
      .groupBy(clientInventoryItems.clientCompanyId)
  );
  const qtyByClient = new Map(
    qtyRows.map((r) => [r.clientCompanyId, Number(r.total ?? 0)])
  );

  return companies.map((c) => {
    const rateRow = ratesByClient.get(c.id);
    const rates: ClientStorageRates = {
      monthlyFlatCents: rateRow?.monthlyFlatCents ?? 0,
      monthlyPerUnitCents: rateRow?.monthlyPerUnitCents ?? 0,
    };
    const handlingRates = {
      handlingPerReceiptCents: rateRow?.handlingPerReceiptCents ?? 0,
      handlingPerPieceCents: rateRow?.handlingPerPieceCents ?? 0,
    };
    const storedUnitCount = qtyByClient.get(c.id) ?? 0;
    return {
      clientCompanyId: c.id,
      clientName: c.name,
      monthlyFlatCents: rates.monthlyFlatCents,
      monthlyPerUnitCents: rates.monthlyPerUnitCents,
      handlingPerReceiptCents: handlingRates.handlingPerReceiptCents,
      handlingPerPieceCents: handlingRates.handlingPerPieceCents,
      storedUnitCount,
      chargeCents: computeStorageChargeCents(rates, storedUnitCount),
      hasRates: hasStorageRateConfigured(rates),
      hasHandlingRates: hasHandlingRateConfigured(handlingRates),
      existingInvoiceId: invoiceByClient.get(c.id) ?? null,
    };
  });
}

export async function upsertClientStorageRates(
  orgId: string,
  clientCompanyId: string,
  formData: FormData
) {
  const session = await requireCommercial();
  if (session.user.orgId !== orgId) throw new Error("Forbidden");

  const monthlyFlatCents = parseDollarsToCents(
    String(formData.get("monthlyFlat") ?? "0")
  );
  const monthlyPerUnitCents = parseDollarsToCents(
    String(formData.get("monthlyPerUnit") ?? "0")
  );
  const handlingPerReceiptCents = parseDollarsToCents(
    String(formData.get("handlingPerReceipt") ?? "0")
  );
  const handlingPerPieceCents = parseDollarsToCents(
    String(formData.get("handlingPerPiece") ?? "0")
  );
  if (
    monthlyFlatCents < 0 ||
    monthlyPerUnitCents < 0 ||
    handlingPerReceiptCents < 0 ||
    handlingPerPieceCents < 0
  ) {
    throw new Error("Rates cannot be negative");
  }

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

  await withOrgQueries(orgId, (db) => [
    db
      .insert(clientCompanyStorageRates)
      .values({
        orgId,
        clientCompanyId,
        monthlyFlatCents,
        monthlyPerUnitCents,
        handlingPerReceiptCents,
        handlingPerPieceCents,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [
          clientCompanyStorageRates.orgId,
          clientCompanyStorageRates.clientCompanyId,
        ],
        set: {
          monthlyFlatCents,
          monthlyPerUnitCents,
          handlingPerReceiptCents,
          handlingPerPieceCents,
          updatedAt: new Date(),
        },
      }),
    activityLogInsert(db, {
      orgId,
      userId: session.user.id,
      action: "storage_rates_updated",
      entityType: "client_company",
      entityId: clientCompanyId,
      metadata: {
        monthlyFlatCents,
        monthlyPerUnitCents,
        handlingPerReceiptCents,
        handlingPerPieceCents,
      },
    }),
  ]);

  revalidatePath("/dashboard/invoices/storage");
}

export type GenerateStorageDraftResult = {
  invoiceId: string;
  created: boolean;
};

async function findStorageBillingRun(
  orgId: string,
  clientCompanyId: string,
  month: string
): Promise<string | null> {
  const [row] = await withOrgQuery<{ invoiceId: string }[]>(orgId, (db) =>
    db
      .select({ invoiceId: storageBillingRuns.invoiceId })
      .from(storageBillingRuns)
      .where(
        and(
          eq(storageBillingRuns.orgId, orgId),
          eq(storageBillingRuns.clientCompanyId, clientCompanyId),
          eq(storageBillingRuns.storageBillingMonth, month)
        )
      )
      .limit(1)
  );
  return row?.invoiceId ?? null;
}

export async function generateStorageDraftInvoice(
  orgId: string,
  clientCompanyId: string,
  storageBillingMonth: string
): Promise<GenerateStorageDraftResult> {
  const session = await requireCommercial();
  if (session.user.orgId !== orgId) throw new Error("Forbidden");

  const month = parseStorageBillingMonth(storageBillingMonth);
  if (!month) throw new Error("Invalid billing month (use YYYY-MM)");

  const existingId = await findStorageBillingRun(orgId, clientCompanyId, month);
  if (existingId) {
    return { invoiceId: existingId, created: false };
  }

  const [rateRow] = await withOrgQuery<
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

  const rates: ClientStorageRates = {
    monthlyFlatCents: rateRow?.monthlyFlatCents ?? 0,
    monthlyPerUnitCents: rateRow?.monthlyPerUnitCents ?? 0,
  };
  if (!hasStorageRateConfigured(rates)) {
    throw new Error("Configure a storage rate for this client first");
  }

  const storedUnitCount = await storedUnitCountForClient(orgId, clientCompanyId);
  const lineDrafts = buildStorageInvoiceLines({
    storageBillingMonth: month,
    rates,
    storedUnitCount,
  });
  if (lineDrafts.length === 0) {
    throw new Error(
      "No storage charge for this month (zero stored units and no flat fee)"
    );
  }

  const org = await loadOrganization(orgId);
  if (!org) throw new Error("Org not found");

  const issueDate = storageBillingIssueDate(month);
  const due = new Date(`${issueDate}T12:00:00`);
  due.setDate(due.getDate() + org.paymentTermsDays);

  const totals = computeCommercialTotals({
    lines: lineDrafts.map((l) => ({
      lineTotalCents: l.lineTotalCents,
      taxable: l.taxable,
      kind: l.kind,
    })),
    defaultTaxRateBps: org.defaultTaxRateBps,
  });

  const invoiceId = crypto.randomUUID();
  const invoiceNumber = await allocateDocumentNumber(orgId, "invoice");
  const periodLabel = formatStorageBillingMonthLabel(month);
  const createdAt = await getEffectiveNow();

  const lineValues = lineDrafts.map((l, i) => ({
    id: crypto.randomUUID(),
    orgId,
    invoiceId,
    sortOrder: i,
    kind: l.kind,
    description: l.description,
    quantity: l.quantity,
    unit: l.unit,
    unitPriceCents: l.unitPriceCents,
    lineTotalCents: l.lineTotalCents,
    taxable: l.taxable,
  }));

  try {
    await withOrgQueries(orgId, (db) => [
      db.insert(invoices).values({
        id: invoiceId,
        orgId,
        clientCompanyId,
        invoiceNumber,
        status: "draft",
        issueDate,
        dueDate: dateKeyIn(due),
        subtotalCents: totals.subtotalCents,
        taxCents: totals.taxCents,
        totalCents: totals.totalCents,
        notesInternal: `Storage billing for ${month} (${periodLabel}).`,
        createdBy: session.user.id,
        createdAt,
        updatedAt: createdAt,
      }),
      db.insert(invoiceLines).values(lineValues),
      db.insert(storageBillingRuns).values({
        orgId,
        clientCompanyId,
        storageBillingMonth: month,
        invoiceId,
        createdByUserId: session.user.id,
      }),
      activityLogInsert(db, {
        orgId,
        userId: session.user.id,
        action: "storage_invoice_draft_created",
        entityType: "invoice",
        entityId: invoiceId,
        metadata: {
          storageBillingMonth: month,
          clientCompanyId,
          chargeCents: totals.totalCents,
        },
      }),
    ]);
  } catch (error) {
    if (isUniqueViolation(error)) {
      const raced = await findStorageBillingRun(orgId, clientCompanyId, month);
      if (raced) {
        return { invoiceId: raced, created: false };
      }
    }
    throw error;
  }

  revalidatePath("/dashboard/invoices/storage");
  revalidatePath("/dashboard/invoices");
  return { invoiceId, created: true };
}