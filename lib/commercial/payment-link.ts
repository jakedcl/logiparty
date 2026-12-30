import { and, eq, inArray } from "drizzle-orm";
import type Stripe from "stripe";
import { withOrgQuery } from "@/lib/db";
import { invoices, type Invoice } from "@/lib/db/schema";
import { PAYABLE_STATUSES } from "@/lib/commercial/payments";
import { getStripe, isStripeConfigured } from "@/lib/stripe";

/**
 * A link that charges exactly the given balance, once. The idempotency key
 * makes a repeated or concurrent request return the same link.
 */
export async function createInvoicePaymentLink(
  stripe: Stripe,
  args: {
    orgId: string;
    invoiceId: string;
    invoiceNumber: string;
    currency: string;
    amountDueCents: number;
    replacesLinkId: string | null;
  }
): Promise<Stripe.PaymentLink> {
  const { orgId, invoiceId, amountDueCents } = args;
  return stripe.paymentLinks.create(
    {
      line_items: [
        {
          price_data: {
            currency: args.currency.toLowerCase(),
            unit_amount: amountDueCents,
            product_data: { name: `Invoice ${args.invoiceNumber}` },
          },
          quantity: 1,
        },
      ],
      restrictions: { completed_sessions: { limit: 1 } },
      metadata: { orgId, invoiceId },
    },
    {
      idempotencyKey: `invoice-link:${invoiceId}:${args.replacesLinkId ?? "first"}:${amountDueCents}`,
    }
  );
}

/**
 * Replace an invoice's payment link after its balance changed: retire the old
 * one and, if money is still owed, store a new one for the remaining balance.
 *
 * Never throws. It runs after a payment is already recorded, and failing there
 * would invite someone to record it twice. The worst case is an invoice with no
 * link, which can still be paid manually.
 *
 * `onlyIfLinkId` limits it to the case where that link is still the current one.
 */
export async function refreshInvoicePaymentLink(args: {
  orgId: string;
  invoiceId: string;
  onlyIfLinkId?: string;
}): Promise<void> {
  const { orgId, invoiceId, onlyIfLinkId } = args;
  try {
    const [invoice] = await withOrgQuery<Invoice[]>(orgId, (database) =>
      database
        .select()
        .from(invoices)
        .where(and(eq(invoices.id, invoiceId), eq(invoices.orgId, orgId)))
        .limit(1)
    );
    if (!invoice) return;
    const oldLinkId = invoice.stripePaymentLinkId;
    if (onlyIfLinkId !== undefined && oldLinkId !== onlyIfLinkId) return;

    // Hide the outdated link first, so a Stripe outage can't leave it on show.
    if (oldLinkId) {
      await withOrgQuery(orgId, (database) =>
        database
          .update(invoices)
          .set({ stripePaymentLinkId: null, stripePaymentLinkUrl: null })
          .where(
            and(
              eq(invoices.id, invoiceId),
              eq(invoices.orgId, orgId),
              eq(invoices.stripePaymentLinkId, oldLinkId)
            )
          )
      );
    }

    const stripe = getStripe();
    if (!stripe) return;
    if (oldLinkId) {
      await stripe.paymentLinks.update(oldLinkId, { active: false });
    }

    const amountDueCents = invoice.totalCents - invoice.amountPaidCents;
    if (
      !isStripeConfigured() ||
      amountDueCents <= 0 ||
      !PAYABLE_STATUSES.includes(invoice.status)
    ) {
      return;
    }
    const link = await createInvoicePaymentLink(stripe, {
      orgId,
      invoiceId,
      invoiceNumber: invoice.invoiceNumber,
      currency: invoice.currency,
      amountDueCents,
      replacesLinkId: oldLinkId,
    });
    const stored = await withOrgQuery<{ id: string }[]>(orgId, (database) =>
      database
        .update(invoices)
        .set({ stripePaymentLinkId: link.id, stripePaymentLinkUrl: link.url })
        .where(
          and(
            eq(invoices.id, invoiceId),
            eq(invoices.orgId, orgId),
            inArray(invoices.status, [...PAYABLE_STATUSES]),
            eq(invoices.totalCents, invoice.totalCents),
            eq(invoices.amountPaidCents, invoice.amountPaidCents)
          )
        )
        .returning({ id: invoices.id })
    );
    // The balance moved again meanwhile; that payment makes its own link.
    if (stored.length === 0) {
      await stripe.paymentLinks.update(link.id, { active: false });
    }
  } catch (err) {
    console.error(
      `[stripe] could not refresh the payment link for invoice ${invoiceId}:`,
      err
    );
  }
}
