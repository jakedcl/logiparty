import { and, eq, exists, inArray, sql } from "drizzle-orm";
import { formatCents } from "@/lib/commercial/money";
import { InvoiceRejectedError } from "@/lib/commercial/payments";
import { withOrgQueries, withOrgQuery } from "@/lib/db";
import {
  clientInventoryReceipts,
  invoiceLines,
  invoices,
  storageBillingRuns,
  type Invoice,
} from "@/lib/db/schema";
import { getOrgTimeZone } from "@/lib/org/time-zone";
import { dateKeyIn } from "@/lib/time/zone";

async function loadInvoice(orgId: string, invoiceId: string): Promise<Invoice> {
  const [invoice] = await withOrgQuery<Invoice[]>(orgId, (database) =>
    database
      .select()
      .from(invoices)
      .where(and(eq(invoices.id, invoiceId), eq(invoices.orgId, orgId)))
      .limit(1)
  );
  if (!invoice) throw new InvoiceRejectedError("Invoice not found");
  return invoice;
}

/**
 * Void an invoice nobody has paid. Storage months and handling fees it billed
 * can be billed again. The UPDATE itself checks that no money is on it, so a
 * payment landing at the same moment is never lost.
 */
export async function voidUnpaidInvoice(args: {
  orgId: string;
  invoiceId: string;
}): Promise<Invoice> {
  const { orgId, invoiceId } = args;
  const results = await withOrgQueries(orgId, (database) => {
    const isVoid = exists(
      database
        .select({ one: sql`1` })
        .from(invoices)
        .where(and(eq(invoices.id, invoiceId), eq(invoices.status, "void")))
    );
    return [
      database
        .update(invoices)
        .set({ status: "void", paidAt: null, updatedAt: new Date() })
        .where(
          and(
            eq(invoices.id, invoiceId),
            eq(invoices.orgId, orgId),
            sql`${invoices.status} <> 'void'`,
            eq(invoices.amountPaidCents, 0)
          )
        )
        .returning(),
      database
        .delete(storageBillingRuns)
        .where(
          and(
            eq(storageBillingRuns.orgId, orgId),
            eq(storageBillingRuns.invoiceId, invoiceId),
            isVoid
          )
        ),
      database
        .update(clientInventoryReceipts)
        .set({ handlingInvoiceLineId: null })
        .where(
          and(
            eq(clientInventoryReceipts.orgId, orgId),
            inArray(
              clientInventoryReceipts.handlingInvoiceLineId,
              database
                .select({ id: invoiceLines.id })
                .from(invoiceLines)
                .where(eq(invoiceLines.invoiceId, invoiceId))
            ),
            isVoid
          )
        ),
    ];
  });
  const [voided] = results[0] as Invoice[];
  if (voided) return voided;

  const invoice = await loadInvoice(orgId, invoiceId);
  throw new InvoiceRejectedError(
    invoice.status === "void"
      ? "This invoice is already void."
      : `${formatCents(invoice.amountPaidCents)} has been paid on this invoice. Refund it before voiding.`
  );
}

/**
 * Record money given back to the client: a negative payment row plus the
 * invoice change, in one statement.
 *
 * `stillOwed` reopens a paid invoice (a bounced check, or a payment entered by
 * mistake). Otherwise a paid invoice stays paid, because the client doesn't
 * owe the refund back. An invoice with a balance always gets a larger one.
 *
 * `expectedPaidCents` is the paid amount the person was looking at, so a double
 * click can't refund twice.
 */
export async function recordInvoiceRefund(args: {
  orgId: string;
  invoiceId: string;
  amountCents: number;
  expectedPaidCents: number;
  stillOwed: boolean;
  recordedByUserId: string;
}): Promise<Invoice> {
  const { orgId, invoiceId, amountCents, expectedPaidCents } = args;
  if (!Number.isInteger(amountCents) || amountCents <= 0) {
    throw new InvoiceRejectedError("Enter a refund amount above $0.");
  }
  const timeZone = await getOrgTimeZone(orgId);
  const result = await withOrgQuery<{ rows: unknown[] }>(orgId, (database) =>
    database.execute(sql`
      WITH upd AS (
        UPDATE invoices SET
          amount_paid_cents = amount_paid_cents - ${amountCents}::int,
          status = CASE
            WHEN status IN ('draft', 'void') THEN status
            WHEN amount_paid_cents - ${amountCents}::int >= total_cents THEN status
            WHEN status = 'paid' AND NOT ${args.stillOwed}::boolean THEN status
            WHEN due_date < ${dateKeyIn(new Date(), timeZone)}::date THEN 'overdue'::invoice_status
            WHEN amount_paid_cents = ${amountCents}::int THEN 'sent'::invoice_status
            ELSE 'partially_paid'::invoice_status END,
          paid_at = CASE
            WHEN status = 'paid' AND ${args.stillOwed}::boolean
             AND amount_paid_cents - ${amountCents}::int < total_cents
            THEN NULL ELSE paid_at END,
          updated_at = now()
        WHERE id = ${invoiceId}::uuid
          AND org_id = ${orgId}::uuid
          AND amount_paid_cents = ${expectedPaidCents}::int
          AND amount_paid_cents >= ${amountCents}::int
        RETURNING id
      )
      INSERT INTO invoice_payments
        (invoice_id, org_id, amount_cents, method, recorded_by_user_id)
      SELECT id, ${orgId}::uuid, -${amountCents}::int, 'other', ${args.recordedByUserId}::uuid
      FROM upd
      RETURNING id
    `)
  );

  const invoice = await loadInvoice(orgId, invoiceId);
  if (result.rows.length > 0) return invoice;
  throw new InvoiceRejectedError(
    invoice.amountPaidCents !== expectedPaidCents
      ? "This invoice changed since you opened it. Reload the page and check the amount paid."
      : `Only ${formatCents(invoice.amountPaidCents)} has been paid, so you can’t refund more than that.`
  );
}
