"use server";

import { and, asc, desc, eq, exists, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { activityLogInsert } from "@/lib/activity/log";
import { canManageCommercial } from "@/lib/auth/permissions";
import {
  computeCommercialTotals,
  formatCents,
  lineTotalFromQtyPrice,
  parseDollarsToCents,
} from "@/lib/commercial/money";
import { applyInvoicePayment } from "@/lib/commercial/apply-payment";
import {
  recordInvoiceRefund,
  voidUnpaidInvoice,
} from "@/lib/commercial/correct-invoice";
import { InvoiceRejectedError } from "@/lib/commercial/payments";
import {
  createInvoicePaymentLink,
  refreshInvoicePaymentLink,
} from "@/lib/commercial/payment-link";
import { allocateDocumentNumber } from "@/lib/commercial/allocate-number";
import { loadOrganization } from "@/lib/org/organization";
import { clientOnlyActor, withOrgQueries, withOrgQuery } from "@/lib/db";
import {
  clientCompanies,
  invoiceLines,
  invoicePayments,
  invoices,
  jobs,
  quoteLines,
  type Invoice,
  type InvoicePayment,
} from "@/lib/db/schema";
import { emailInvoiceSent, emailInvoiceVoided } from "@/lib/commercial/email-events";
import { buildCommercialPdf, type PdfLine } from "@/lib/pdf/commercial-pdf";
import {
  getCommercialDownloadUrl,
  isStorageConfigured,
  putCommercialPdf,
} from "@/lib/storage/commercial";
import { getSessionClientCompany, requireSession } from "@/lib/org/context";
import { getStripe, isStripeConfigured } from "@/lib/stripe";
import { getEffectiveNow } from "@/lib/time/effective-now";
import { addDaysToDateKey, dateKeyIn } from "@/lib/time/zone";

async function requireCommercial() {
  const session = await requireSession();
  if (!canManageCommercial(session.user)) throw new Error("Forbidden");
  return session;
}

type FormResult = { error: string } | void;

/** Turn a refusal into a message on the form. Anything else still throws. */
async function showRefusal(change: () => Promise<void>): Promise<FormResult> {
  try {
    await change();
  } catch (error) {
    if (error instanceof InvoiceRejectedError) return { error: error.message };
    throw error;
  }
}

/** Dollars from a form field, as cents above zero. */
function positiveCents(formData: FormData, field: string): number {
  let cents: number;
  try {
    cents = parseDollarsToCents(String(formData.get(field) ?? ""));
  } catch {
    throw new InvoiceRejectedError("Enter the amount as a number, like 25.00.");
  }
  if (cents <= 0) throw new InvoiceRejectedError("Enter an amount above $0.");
  return cents;
}

export type InvoiceListRow = Invoice & { clientName: string | null };

export async function listInvoices(orgId: string): Promise<InvoiceListRow[]> {
  const session = await requireCommercial();
  if (session.user.orgId !== orgId) throw new Error("Forbidden");
  return withOrgQuery<InvoiceListRow[]>(orgId, (database) =>
    database
      .select({
        id: invoices.id,
        orgId: invoices.orgId,
        clientCompanyId: invoices.clientCompanyId,
        jobId: invoices.jobId,
        quoteId: invoices.quoteId,
        invoiceNumber: invoices.invoiceNumber,
        status: invoices.status,
        issueDate: invoices.issueDate,
        dueDate: invoices.dueDate,
        currency: invoices.currency,
        subtotalCents: invoices.subtotalCents,
        taxCents: invoices.taxCents,
        totalCents: invoices.totalCents,
        amountPaidCents: invoices.amountPaidCents,
        notesClient: invoices.notesClient,
        notesInternal: invoices.notesInternal,
        sentAt: invoices.sentAt,
        paidAt: invoices.paidAt,
        stripePaymentLinkId: invoices.stripePaymentLinkId,
        stripePaymentLinkUrl: invoices.stripePaymentLinkUrl,
        pdfStorageKey: invoices.pdfStorageKey,
        createdBy: invoices.createdBy,
        createdAt: invoices.createdAt,
        updatedAt: invoices.updatedAt,
        clientName: clientCompanies.name,
      })
      .from(invoices)
      .leftJoin(
        clientCompanies,
        eq(invoices.clientCompanyId, clientCompanies.id)
      )
      .where(eq(invoices.orgId, orgId))
      .orderBy(desc(invoices.updatedAt))
  );
}

export type JobInvoiceRow = Pick<
  Invoice,
  | "id"
  | "invoiceNumber"
  | "status"
  | "issueDate"
  | "currency"
  | "totalCents"
  | "amountPaidCents"
>;

/** Invoices already made for one job, newest first. */
export async function listJobInvoices(
  orgId: string,
  jobId: string
): Promise<JobInvoiceRow[]> {
  const session = await requireCommercial();
  if (session.user.orgId !== orgId) throw new Error("Forbidden");
  return withOrgQuery<JobInvoiceRow[]>(orgId, (database) =>
    database
      .select({
        id: invoices.id,
        invoiceNumber: invoices.invoiceNumber,
        status: invoices.status,
        issueDate: invoices.issueDate,
        currency: invoices.currency,
        totalCents: invoices.totalCents,
        amountPaidCents: invoices.amountPaidCents,
      })
      .from(invoices)
      .where(and(eq(invoices.orgId, orgId), eq(invoices.jobId, jobId)))
      .orderBy(desc(invoices.createdAt))
  );
}

export async function createInvoiceFromJob(orgId: string, jobId: string) {
  const session = await requireCommercial();
  if (session.user.orgId !== orgId) throw new Error("Forbidden");

  const [job] = await withOrgQuery<(typeof jobs.$inferSelect)[]>(orgId, (database) =>
    database
      .select()
      .from(jobs)
      .where(and(eq(jobs.orgId, orgId), eq(jobs.id, jobId)))
      .limit(1)
  );
  if (!job) throw new Error("Job not found");

  const orgRows = [await loadOrganization(orgId)];
  const org = orgRows[0];
  if (!org) throw new Error("Org not found");

  const now = await getEffectiveNow();
  const issueDate = dateKeyIn(now, org.timeZone);

  let quoteLinesRows: (typeof quoteLines.$inferSelect)[] = [];
  if (job.quoteId) {
    quoteLinesRows = await withOrgQuery<(typeof quoteLines.$inferSelect)[]>(
      orgId,
      (database) =>
        database
          .select()
          .from(quoteLines)
          .where(eq(quoteLines.quoteId, job.quoteId!))
    );
  }

  const invoiceId = crypto.randomUUID();
  const lineValues = quoteLinesRows.map((l, i) => ({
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

  const totals = computeCommercialTotals({
    lines: lineValues.map((l) => ({
      lineTotalCents: l.lineTotalCents,
      taxable: l.taxable,
      kind: l.kind,
    })),
    defaultTaxRateBps: org.defaultTaxRateBps,
  });

  // Allocate the number atomically, then write the invoice and its lines in a
  // single transaction so a failure cannot leave an invoice without lines.
  const invoiceNumber = await allocateDocumentNumber(orgId, "invoice");
  await withOrgQueries(orgId, (database) => [
    database.insert(invoices).values({
      id: invoiceId,
      orgId,
      clientCompanyId: job.clientCompanyId,
      jobId,
      quoteId: job.quoteId,
      invoiceNumber,
      status: "draft",
      issueDate,
      dueDate: addDaysToDateKey(issueDate, org.paymentTermsDays),
      subtotalCents: totals.subtotalCents,
      taxCents: totals.taxCents,
      totalCents: totals.totalCents,
      createdBy: session.user.id,
      createdAt: now,
      updatedAt: now,
    }),
    ...(lineValues.length > 0
      ? [database.insert(invoiceLines).values(lineValues)]
      : []),
  ]);

  redirect(`/dashboard/invoices/${invoiceId}`);
}

const ADDABLE_KINDS = ["damage_loss", "discount"] as const;

/** Add a charge, or a discount entered as a positive dollar amount. */
export async function addInvoiceLine(
  orgId: string,
  invoiceId: string,
  formData: FormData
): Promise<FormResult> {
  const session = await requireCommercial();
  if (session.user.orgId !== orgId) throw new Error("Forbidden");
  const kind = ADDABLE_KINDS.find((k) => k === formData.get("kind"));
  if (!kind) throw new Error("Unknown line type");

  return showRefusal(async () => {
    const description = String(formData.get("description") ?? "").trim();
    if (!description) throw new InvoiceRejectedError("Add a description.");
    const amountCents = positiveCents(formData, "unitPrice");
    const quantity = kind === "discount" ? 1 : Number(formData.get("quantity"));
    if (!(quantity > 0) || !Number.isFinite(quantity)) {
      throw new InvoiceRejectedError("Enter a quantity above 0.");
    }
    const unitPriceCents = kind === "discount" ? -amountCents : amountCents;
    await assertDraftInvoice(orgId, invoiceId);

    if (kind === "discount") {
      const { lines } = await getInvoiceDetail(orgId, invoiceId);
      const { subtotalCents } = computeCommercialTotals({
        lines,
        defaultTaxRateBps: 0,
      });
      if (amountCents > subtotalCents) {
        throw new InvoiceRejectedError(
          `The discount can’t be more than the subtotal (${formatCents(subtotalCents)}).`
        );
      }
    }

    await withOrgQuery(orgId, (database) =>
      database.insert(invoiceLines).values({
        orgId,
        invoiceId,
        sortOrder: sql`(SELECT coalesce(max(sort_order), -1) + 1 FROM invoice_lines WHERE invoice_id = ${invoiceId}::uuid)`,
        description,
        kind,
        quantity: String(quantity),
        unitPriceCents,
        lineTotalCents: lineTotalFromQtyPrice(quantity, unitPriceCents),
      })
    );
    await recalcInvoice(orgId, invoiceId);
    revalidatePath(`/dashboard/invoices/${invoiceId}`);
  });
}

export async function removeInvoiceLine(
  orgId: string,
  invoiceId: string,
  lineId: string
): Promise<FormResult> {
  const session = await requireCommercial();
  if (session.user.orgId !== orgId) throw new Error("Forbidden");
  return showRefusal(async () => {
    await assertDraftInvoice(orgId, invoiceId);
    await withOrgQuery(orgId, (database) =>
      database.delete(invoiceLines).where(
        and(
          eq(invoiceLines.id, lineId),
          eq(invoiceLines.orgId, orgId),
          eq(invoiceLines.invoiceId, invoiceId),
          exists(
            database
              .select({ one: sql`1` })
              .from(invoices)
              .where(
                and(eq(invoices.id, invoiceId), eq(invoices.status, "draft"))
              )
          )
        )
      )
    );
    await recalcInvoice(orgId, invoiceId);
    revalidatePath(`/dashboard/invoices/${invoiceId}`);
  });
}

/** Lines and totals are frozen once the client has the invoice. */
async function assertDraftInvoice(orgId: string, invoiceId: string) {
  const [invoice] = await withOrgQuery<{ status: Invoice["status"] }[]>(
    orgId,
    (database) =>
      database
        .select({ status: invoices.status })
        .from(invoices)
        .where(and(eq(invoices.orgId, orgId), eq(invoices.id, invoiceId)))
        .limit(1)
  );
  if (!invoice) throw new Error("Invoice not found");
  if (invoice.status !== "draft") {
    throw new InvoiceRejectedError("Only draft invoices can be changed or sent.");
  }
}

async function recalcInvoice(orgId: string, invoiceId: string) {
  const orgRows = [await loadOrganization(orgId)];
  const org = orgRows[0]!;
  const lines = await withOrgQuery<(typeof invoiceLines.$inferSelect)[]>(
    orgId,
    (database) =>
      database
        .select()
        .from(invoiceLines)
        .where(eq(invoiceLines.invoiceId, invoiceId))
        .orderBy(asc(invoiceLines.sortOrder))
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
  await withOrgQuery(orgId, (database) =>
    database
      .update(invoices)
      .set({
        subtotalCents: totals.subtotalCents,
        taxCents: totals.taxCents,
        totalCents: totals.totalCents,
        updatedAt,
      })
      .where(and(eq(invoices.id, invoiceId), eq(invoices.status, "draft")))
  );
}

export async function sendInvoice(
  orgId: string,
  invoiceId: string
): Promise<FormResult> {
  const session = await requireCommercial();
  if (session.user.orgId !== orgId) throw new Error("Forbidden");
  return showRefusal(() => sendDraftInvoice(session, orgId, invoiceId));
}

async function sendDraftInvoice(
  session: Awaited<ReturnType<typeof requireCommercial>>,
  orgId: string,
  invoiceId: string
) {
  await assertDraftInvoice(orgId, invoiceId);
  await recalcInvoice(orgId, invoiceId);

  const invoiceRows = await withOrgQuery<(typeof invoices.$inferSelect)[]>(
    orgId,
    (database) =>
      database
        .select()
        .from(invoices)
        .where(and(eq(invoices.orgId, orgId), eq(invoices.id, invoiceId)))
        .limit(1)
  );
  const invoice = invoiceRows[0];
  if (!invoice) throw new Error("Invoice not found");
  if (invoice.totalCents < 0) {
    throw new InvoiceRejectedError(
      "The total is below $0. Remove or reduce a discount before sending."
    );
  }

  const orgRows = [await loadOrganization(orgId)];
  const org = orgRows[0]!;

  const companyRows = await withOrgQuery<{ name: string }[]>(orgId, (database) =>
    database
      .select({ name: clientCompanies.name })
      .from(clientCompanies)
      .where(eq(clientCompanies.id, invoice.clientCompanyId))
      .limit(1)
  );

  const lines = await withOrgQuery<(typeof invoiceLines.$inferSelect)[]>(
    orgId,
    (database) =>
      database
        .select()
        .from(invoiceLines)
        .where(eq(invoiceLines.invoiceId, invoiceId))
        .orderBy(asc(invoiceLines.sortOrder))
  );

  // Tax lines aren't in the totals; leave them out, as the quote PDF does.
  const pdfLines: PdfLine[] = lines
    .filter((l) => l.kind !== "tax")
    .map((l) => ({
      description: l.description,
      quantity: String(l.quantity),
      unit: l.unit,
      unitPrice: formatCents(l.unitPriceCents),
      lineTotal: formatCents(l.lineTotalCents),
    }));

  const bytes = await buildCommercialPdf({
    orgName: org.name,
    orgPrimaryColor: org.primaryColor ?? undefined,
    documentLabel: "Invoice",
    documentNumber: invoice.invoiceNumber,
    clientName: companyRows[0]?.name ?? "Client",
    issueDate: String(invoice.issueDate),
    dueDate: String(invoice.dueDate),
    lines: pdfLines,
    subtotal: formatCents(invoice.subtotalCents),
    taxLabel: org.taxLabel,
    taxAmount: formatCents(invoice.taxCents),
    total: formatCents(invoice.totalCents),
    notesClient: invoice.notesClient ?? undefined,
    footer: org.invoiceFooterText ?? undefined,
  });

  let pdfKey: string | null = null;
  if (isStorageConfigured()) {
    pdfKey = await putCommercialPdf({
      orgId,
      docType: "invoices",
      docId: invoiceId,
      version: 1,
      bytes,
    });
  }

  let paymentLinkUrl: string | null = null;
  let paymentLinkId: string | null = null;
  if (isStripeConfigured()) {
    const stripe = getStripe()!;
    const amountDue = invoice.totalCents - invoice.amountPaidCents;
    if (amountDue > 0) {
      const link = await createInvoicePaymentLink(stripe, {
        orgId,
        invoiceId,
        invoiceNumber: invoice.invoiceNumber,
        currency: invoice.currency,
        amountDueCents: amountDue,
        replacesLinkId: invoice.stripePaymentLinkId,
      });
      paymentLinkUrl = link.url;
      paymentLinkId = link.id;
    }
  }

  const sentAt = await getEffectiveNow();
  await withOrgQueries(orgId, (database) => [
    database
      .update(invoices)
      .set({
        status: "sent",
        sentAt,
        pdfStorageKey: pdfKey,
        stripePaymentLinkId: paymentLinkId,
        stripePaymentLinkUrl: paymentLinkUrl,
        updatedAt: sentAt,
      })
      .where(and(eq(invoices.id, invoiceId), eq(invoices.status, "draft"))),
    activityLogInsert(database, {
      orgId,
      userId: session.user.id,
      action: `Sent invoice ${invoice.invoiceNumber}`,
      entityType: "invoice",
      entityId: invoiceId,
      jobId: invoice.jobId,
      isClientVisible: true,
      createdAt: sentAt,
    }),
  ]);

  await emailInvoiceSent({
    orgId,
    orgName: org.name,
    orgSlug: session.user.orgSlug ?? "",
    clientCompanyId: invoice.clientCompanyId,
    invoiceNumber: invoice.invoiceNumber,
    invoiceId,
  });

  revalidatePath("/dashboard/invoices");
  revalidatePath(`/dashboard/invoices/${invoiceId}`);
  revalidatePath("/portal/invoices");
}

export async function listPortalInvoices(orgId: string): Promise<Invoice[]> {
  const session = await requireSession();
  if (session.user.orgId !== orgId) throw new Error("Forbidden");
  if (!session.user.isClient) throw new Error("Forbidden");
  const company = await getSessionClientCompany(session);
  if (!company) throw new Error("No client company");
  const actor = clientOnlyActor(
    {
      id: session.user.id,
      isOrgAdmin: session.user.isOrgAdmin,
      isManager: session.user.isManager,
      isStaff: session.user.isStaff,
      isClient: session.user.isClient,
    },
    company.id
  );
  return withOrgQuery<Invoice[]>(
    orgId,
    (database) =>
      database
        .select()
        .from(invoices)
        .where(
          and(
            eq(invoices.orgId, orgId),
            eq(invoices.clientCompanyId, company.id)
          )
        )
        .orderBy(desc(invoices.sentAt)),
    actor
  );
}

export async function getInvoiceDetail(
  orgId: string,
  invoiceId: string
): Promise<{
  invoice: typeof invoices.$inferSelect | undefined;
  lines: (typeof invoiceLines.$inferSelect)[];
  payments: InvoicePayment[];
}> {
  const session = await requireCommercial();
  if (session.user.orgId !== orgId) throw new Error("Forbidden");
  const invoiceRows = await withOrgQuery<(typeof invoices.$inferSelect)[]>(
    orgId,
    (database) =>
      database
        .select()
        .from(invoices)
        .where(and(eq(invoices.orgId, orgId), eq(invoices.id, invoiceId)))
        .limit(1)
  );
  const lines = await withOrgQuery<(typeof invoiceLines.$inferSelect)[]>(
    orgId,
    (database) =>
      database
        .select()
        .from(invoiceLines)
        .where(eq(invoiceLines.invoiceId, invoiceId))
        .orderBy(asc(invoiceLines.sortOrder))
  );
  const payments = await withOrgQuery<InvoicePayment[]>(orgId, (database) =>
    database
      .select()
      .from(invoicePayments)
      .where(
        and(
          eq(invoicePayments.orgId, orgId),
          eq(invoicePayments.invoiceId, invoiceId)
        )
      )
      .orderBy(asc(invoicePayments.paidAt))
  );
  return { invoice: invoiceRows[0], lines, payments };
}

export async function recordManualPayment(
  orgId: string,
  invoiceId: string,
  formData: FormData
): Promise<FormResult> {
  const session = await requireCommercial();
  if (session.user.orgId !== orgId) throw new Error("Forbidden");
  return showRefusal(async () => {
    await applyInvoicePayment({
      orgId,
      invoiceId,
      amountCents: positiveCents(formData, "amount"),
      method: "other",
      recordedByUserId: session.user.id,
    });
    await afterBalanceChange(orgId, invoiceId);
  });
}

/** Record money already given back. This never moves money in Stripe. */
export async function recordRefund(
  orgId: string,
  invoiceId: string,
  formData: FormData
): Promise<FormResult> {
  const session = await requireCommercial();
  if (session.user.orgId !== orgId) throw new Error("Forbidden");
  return showRefusal(async () => {
    const amountCents = positiveCents(formData, "amount");
    const invoice = await recordInvoiceRefund({
      orgId,
      invoiceId,
      amountCents,
      expectedPaidCents: Number(formData.get("paidCents")),
      stillOwed: formData.get("stillOwed") === "1",
      recordedByUserId: session.user.id,
    });
    await withOrgQuery(orgId, (database) =>
      activityLogInsert(database, {
        orgId,
        userId: session.user.id,
        action: `Recorded a ${formatCents(amountCents)} refund on invoice ${invoice.invoiceNumber}`,
        entityType: "invoice",
        entityId: invoiceId,
        jobId: invoice.jobId,
      })
    );
    await afterBalanceChange(orgId, invoiceId);
  });
}

export async function voidInvoice(
  orgId: string,
  invoiceId: string
): Promise<FormResult> {
  const session = await requireCommercial();
  if (session.user.orgId !== orgId) throw new Error("Forbidden");
  return showRefusal(async () => {
    const invoice = await voidUnpaidInvoice({ orgId, invoiceId });
    await withOrgQuery(orgId, (database) =>
      activityLogInsert(database, {
        orgId,
        userId: session.user.id,
        action: `Voided invoice ${invoice.invoiceNumber}`,
        entityType: "invoice",
        entityId: invoiceId,
        jobId: invoice.jobId,
        isClientVisible: invoice.sentAt !== null,
      })
    );
    await afterBalanceChange(orgId, invoiceId);
    revalidatePath("/dashboard/invoices/storage");

    // Drafts were never sent, so the client knows nothing about them.
    if (!invoice.sentAt) return;
    after(() =>
      emailInvoiceVoided({
        orgId,
        orgName: session.user.orgName ?? "Operations",
        orgSlug: session.user.orgSlug ?? "",
        clientCompanyId: invoice.clientCompanyId,
        invoiceNumber: invoice.invoiceNumber,
      }).catch((err) => console.error("[email]", err))
    );
  });
}

/** The old payment link still asks for the previous balance. */
async function afterBalanceChange(orgId: string, invoiceId: string) {
  await refreshInvoicePaymentLink({ orgId, invoiceId });
  revalidatePath("/dashboard/invoices");
  revalidatePath(`/dashboard/invoices/${invoiceId}`);
  revalidatePath("/portal/invoices");
}

export async function getInvoicePdfUrl(orgId: string, invoiceId: string) {
  const session = await requireSession();
  if (session.user.orgId !== orgId) throw new Error("Forbidden");
  const isManager = canManageCommercial(session.user);
  let actor;
  if (session.user.isClient && !isManager) {
    const company = await getSessionClientCompany(session);
    if (!company) throw new Error("Forbidden");
    actor = clientOnlyActor(
      {
        id: session.user.id,
        isOrgAdmin: session.user.isOrgAdmin,
        isManager: session.user.isManager,
        isStaff: session.user.isStaff,
        isClient: session.user.isClient,
      },
      company.id
    );
  } else if (!isManager) {
    throw new Error("Forbidden");
  }

  const invoiceRows = await withOrgQuery<(typeof invoices.$inferSelect)[]>(
    orgId,
    (database) =>
      database
        .select()
        .from(invoices)
        .where(and(eq(invoices.orgId, orgId), eq(invoices.id, invoiceId)))
        .limit(1),
    actor
  );
  const invoice = invoiceRows[0];
  if (!invoice?.pdfStorageKey || !isStorageConfigured()) {
    throw new Error("PDF not available yet — send the invoice first");
  }
  return getCommercialDownloadUrl(invoice.pdfStorageKey);
}
