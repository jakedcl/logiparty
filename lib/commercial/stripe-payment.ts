import { and, asc, desc, eq, or, sql } from "drizzle-orm";
import { activityLogInsertIf } from "@/lib/activity/log";
import {
  applyInvoicePayment,
  PaymentRejectedError,
} from "@/lib/commercial/apply-payment";
import { formatCents } from "@/lib/commercial/money";
import { db, withOrgQueries, withOrgQuery } from "@/lib/db";
import {
  invoicePayments,
  invoices,
  orgMemberships,
  type Invoice,
} from "@/lib/db/schema";
import { notifyManagers } from "@/lib/email/notify";
import { findOrganization } from "@/lib/org/organization";

export type StripePayment = {
  orgId: string;
  invoiceId: string;
  amountCents: number;
  /** ISO code as Stripe sends it (lowercase). */
  currency: string;
  /** Payment intent id: the unique key that makes repeats harmless. */
  paymentId: string;
};

/**
 * Record money Stripe has already collected for an invoice.
 *
 * Safe to run any number of times, at once or after a crash: the payment row
 * and the invoice change are one statement keyed by the payment id.
 *
 * Refusing money that no longer fits (paid by check meanwhile, voided, total
 * changed) would lose track of it, so it is recorded on the invoice anyway and
 * flagged to managers. Only database faults throw, so Stripe retries just those.
 */
export async function settleStripePayment(
  payment: StripePayment
): Promise<"applied" | "duplicate" | "needs_review"> {
  const { orgId, invoiceId, amountCents, paymentId } = payment;
  if (await isRecorded(paymentId)) return "duplicate";

  const [invoice] = await withOrgQuery<Invoice[]>(orgId, (database) =>
    database
      .select()
      .from(invoices)
      .where(and(eq(invoices.id, invoiceId), eq(invoices.orgId, orgId)))
      .limit(1)
  );
  if (!invoice) {
    await flagForReview(payment, null, "it names an invoice that isn't in this workspace");
    return "needs_review";
  }
  // Cents of another currency can't be added to this invoice's balance.
  if (invoice.currency.toLowerCase() !== payment.currency.toLowerCase()) {
    await flagForReview(payment, invoice, `the invoice is in ${invoice.currency}`);
    return "needs_review";
  }

  try {
    await applyInvoicePayment({
      orgId,
      invoiceId,
      amountCents,
      method: "stripe",
      stripePaymentIntentId: paymentId,
    });
    return "applied";
  } catch (err) {
    // A concurrent delivery got there first.
    if (await isRecorded(paymentId)) return "duplicate";
    if (!(err instanceof PaymentRejectedError)) throw err;
  }

  // Flag first: a crash in between is then retried in full, not as a duplicate.
  await flagForReview(
    payment,
    invoice,
    "it is more than the invoice still owed, or the invoice is closed"
  );
  return (await recordUnfittingPayment(payment)) ? "needs_review" : "duplicate";
}

async function isRecorded(paymentId: string): Promise<boolean> {
  if (!db) throw new Error("DATABASE_URL is not configured");
  const rows = await db
    .select({ id: invoicePayments.id })
    .from(invoicePayments)
    .where(eq(invoicePayments.stripePaymentIntentId, paymentId))
    .limit(1);
  return rows.length > 0;
}

/**
 * Same single statement as applyInvoicePayment, without the balance rule: the
 * amount paid may pass the total, and a void or draft invoice keeps its status.
 * Returns false if the payment was already recorded.
 */
async function recordUnfittingPayment(p: StripePayment): Promise<boolean> {
  const result = await withOrgQuery<{ rows: unknown[] }>(p.orgId, (database) =>
    database.execute(sql`
      WITH pay AS (
        INSERT INTO invoice_payments
          (invoice_id, org_id, amount_cents, method, stripe_payment_intent_id)
        SELECT id, org_id, ${p.amountCents}::int, 'stripe', ${p.paymentId}
        FROM invoices
        WHERE id = ${p.invoiceId}::uuid AND org_id = ${p.orgId}::uuid
        ON CONFLICT DO NOTHING
        RETURNING invoice_id
      )
      UPDATE invoices i SET
        amount_paid_cents = i.amount_paid_cents + ${p.amountCents}::int,
        status = CASE
          WHEN i.status IN ('sent', 'partially_paid', 'overdue')
           AND i.amount_paid_cents + ${p.amountCents}::int >= i.total_cents
          THEN 'paid'::invoice_status ELSE i.status END,
        paid_at = CASE
          WHEN i.status IN ('sent', 'partially_paid', 'overdue')
           AND i.amount_paid_cents + ${p.amountCents}::int >= i.total_cents
          THEN now() ELSE i.paid_at END,
        updated_at = now()
      FROM pay
      WHERE i.id = pay.invoice_id
      RETURNING i.id
    `)
  );
  return result.rows.length > 0;
}

/**
 * Tell managers about collected money that needs a person: one activity log
 * entry per payment, plus an email. The console line is the last resort.
 */
async function flagForReview(
  p: StripePayment,
  invoice: Invoice | null,
  why: string
): Promise<void> {
  // Only USD is billed today; other currencies may not have two decimals.
  const amount =
    p.currency.toLowerCase() === "usd"
      ? formatCents(p.amountCents)
      : `${p.amountCents} ${p.currency.toUpperCase()} (smallest unit)`;
  const target = invoice ? `invoice ${invoice.invoiceNumber}` : "an unknown invoice";
  const message = `Stripe payment of ${amount} for ${target} needs review: ${why}. Refund it in Stripe or credit the client`;
  console.error(`[stripe webhook] ${message} (${p.paymentId}, org ${p.orgId})`);

  const org = await findOrganization(p.orgId);
  const userId = org && (invoice?.createdBy ?? (await firstManagerId(p.orgId)));
  if (!org || !userId) return;

  // The lock makes concurrent deliveries take turns, so the check below holds.
  const results = await withOrgQueries(p.orgId, (database) => [
    database.execute(
      sql`SELECT pg_advisory_xact_lock(hashtextextended(${p.paymentId}, 0))`
    ),
    activityLogInsertIf(
      database,
      {
        orgId: p.orgId,
        // The log needs a user; like the cron, use whoever made the record.
        userId,
        action: message,
        entityType: "invoice",
        entityId: invoice?.id ?? null,
        jobId: invoice?.jobId ?? null,
        metadata: {
          stripePaymentId: p.paymentId,
          amountCents: p.amountCents,
          currency: p.currency,
          requestedInvoiceId: p.invoiceId,
        },
      },
      sql`NOT EXISTS (
        SELECT 1 FROM activity_logs
        WHERE org_id = ${p.orgId}::uuid
          AND metadata->>'stripePaymentId' = ${p.paymentId}
      )`
    ),
  ]);
  if ((results[1] as { rowCount: number | null }).rowCount === 0) return;

  try {
    await notifyManagers({
      orgId: p.orgId,
      orgName: org.name,
      orgSlug: org.slug,
      subject: `Stripe payment of ${amount} needs review`,
      headline: "A payment needs review",
      body: `${message}. Stripe payment id: ${p.paymentId}.`,
      path: invoice ? `/dashboard/invoices/${invoice.id}` : "/dashboard/invoices",
    });
  } catch (err) {
    console.error("[stripe webhook] review email failed:", err);
  }
}

async function firstManagerId(orgId: string): Promise<string | undefined> {
  if (!db) return undefined;
  const [row] = await db
    .select({ userId: orgMemberships.userId })
    .from(orgMemberships)
    .where(
      and(
        eq(orgMemberships.orgId, orgId),
        or(eq(orgMemberships.isOrgAdmin, true), eq(orgMemberships.isManager, true))
      )
    )
    .orderBy(desc(orgMemberships.isOrgAdmin), asc(orgMemberships.userId))
    .limit(1);
  return row?.userId;
}
