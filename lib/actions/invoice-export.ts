"use server";

import { and, asc, eq, gte, inArray, lte } from "drizzle-orm";
import { canManageCommercial } from "@/lib/auth/permissions";
import {
  buildInvoiceExportCsv,
  type InvoiceExportInvoice,
  type InvoiceExportPayment,
} from "@/lib/commercial/invoice-export-csv";
import { withOrgQuery } from "@/lib/db";
import {
  clientCompanies,
  invoicePayments,
  invoices,
} from "@/lib/db/schema";
import { requireSession } from "@/lib/org/context";
import { getOrgTimeZone } from "@/lib/org/time-zone";
import {
  isInvoiceExportDateKey,
} from "@/lib/commercial/invoice-export-range";
import { dateKeyIn } from "@/lib/time/zone";

async function requireCommercial() {
  const session = await requireSession();
  if (!canManageCommercial(session.user)) throw new Error("Forbidden");
  return session;
}

function assertDateRange(fromKey: string, toKey: string) {
  if (!isInvoiceExportDateKey(fromKey) || !isInvoiceExportDateKey(toKey)) {
    throw new Error("Invalid date range");
  }
  if (fromKey > toKey) throw new Error("from must be on or before to");
}

/**
 * Export invoices (by issue date in the business calendar) and their payment
 * lines for bookkeeper CSV import. Drafts are omitted, and so are void invoices
 * unless money moved on them.
 */
export async function exportInvoicesCsv(
  orgId: string,
  fromKey: string,
  toKey: string
): Promise<string> {
  const session = await requireCommercial();
  if (session.user.orgId !== orgId) throw new Error("Forbidden");
  assertDateRange(fromKey, toKey);
  const timeZone = await getOrgTimeZone(orgId);

  type Row = {
    id: string;
    invoiceNumber: string;
    clientName: string | null;
    issueDate: string;
    dueDate: string;
    sentAt: Date | null;
    status: string;
    currency: string;
    subtotalCents: number;
    taxCents: number;
    totalCents: number;
    amountPaidCents: number;
  };

  const rows = await withOrgQuery<Row[]>(orgId, (database) =>
    database
      .select({
        id: invoices.id,
        invoiceNumber: invoices.invoiceNumber,
        clientName: clientCompanies.name,
        issueDate: invoices.issueDate,
        dueDate: invoices.dueDate,
        sentAt: invoices.sentAt,
        status: invoices.status,
        currency: invoices.currency,
        subtotalCents: invoices.subtotalCents,
        taxCents: invoices.taxCents,
        totalCents: invoices.totalCents,
        amountPaidCents: invoices.amountPaidCents,
      })
      .from(invoices)
      .leftJoin(
        clientCompanies,
        eq(invoices.clientCompanyId, clientCompanies.id)
      )
      .where(
        and(
          eq(invoices.orgId, orgId),
          gte(invoices.issueDate, fromKey),
          lte(invoices.issueDate, toKey)
        )
      )
      .orderBy(asc(invoices.issueDate), asc(invoices.invoiceNumber))
  );

  const sent = rows.filter((r) => r.status !== "draft");

  const invoiceIds = sent.map((r) => r.id);
  type PayRow = {
    invoiceId: string;
    invoiceNumber: string;
    amountCents: number;
    method: string;
    paidAt: Date;
  };

  const payRows =
    invoiceIds.length === 0
      ? []
      : await withOrgQuery<PayRow[]>(orgId, (database) =>
          database
            .select({
              invoiceId: invoicePayments.invoiceId,
              invoiceNumber: invoices.invoiceNumber,
              amountCents: invoicePayments.amountCents,
              method: invoicePayments.method,
              paidAt: invoicePayments.paidAt,
            })
            .from(invoicePayments)
            .innerJoin(invoices, eq(invoicePayments.invoiceId, invoices.id))
            .where(
              and(
                eq(invoicePayments.orgId, orgId),
                inArray(invoicePayments.invoiceId, invoiceIds)
              )
            )
            .orderBy(asc(invoicePayments.paidAt))
        );

  const withMoney = new Set(payRows.map((p) => p.invoiceId));
  const billable = sent.filter(
    (r) => r.status !== "void" || withMoney.has(r.id)
  );
  const byId = new Map(billable.map((r) => [r.id, r]));

  const toInvoiceExport = (r: Row): InvoiceExportInvoice => ({
    invoiceNumber: r.invoiceNumber,
    clientName: r.clientName ?? "",
    issueDate: r.issueDate,
    dueDate: r.dueDate,
    sentDate: r.sentAt ? dateKeyIn(r.sentAt, timeZone) : "",
    status: r.status,
    currency: r.currency,
    subtotalCents: r.subtotalCents,
    taxCents: r.taxCents,
    totalCents: r.totalCents,
    amountPaidCents: r.amountPaidCents,
  });

  const exportInvoices = billable.map(toInvoiceExport);

  const exportPayments: InvoiceExportPayment[] = payRows.map((p) => {
    const inv = byId.get(p.invoiceId);
    if (!inv) throw new Error("Payment invoice missing");
    const base = toInvoiceExport(inv);
    return {
      ...base,
      paymentDate: dateKeyIn(p.paidAt, timeZone),
      paymentAmountCents: p.amountCents,
      paymentMethod: p.method,
    };
  });

  return buildInvoiceExportCsv({
    invoices: exportInvoices,
    payments: exportPayments,
  });
}