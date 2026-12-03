import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { db } from "@/lib/db";
import {
  invoicePayments,
  invoices,
  organizations,
  stripeProcessedEvents,
} from "@/lib/db/schema";
import {
  getStripe,
  isStripeWebhookConfigured,
  mapStripeSubscriptionStatus,
} from "@/lib/stripe";

export const runtime = "nodejs";

/**
 * Stripe webhooks — apex URL: https://logiparty.com/api/stripe/webhook
 * Uses raw body for signature verification. No auth cookie required.
 */
export async function POST(request: Request) {
  if (!isStripeWebhookConfigured()) {
    return NextResponse.json(
      { error: "Stripe webhook is not configured" },
      { status: 503 }
    );
  }

  const stripe = getStripe();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET!.trim();
  if (!stripe) {
    return NextResponse.json({ error: "Stripe not configured" }, { status: 503 });
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ error: "Missing signature" }, { status: 400 });
  }

  const rawBody = await request.text();

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid signature";
    console.error("[stripe webhook] signature verification failed:", message);
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  if (!db) {
    return NextResponse.json({ error: "Database not configured" }, { status: 500 });
  }

  if (await isStripeEventProcessed(event.id)) {
    return NextResponse.json({ received: true, duplicate: true });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed":
        await handleCheckoutCompleted(
          event.data.object as Stripe.Checkout.Session
        );
        break;
      case "customer.subscription.updated":
        await handleSubscriptionUpdated(
          event.data.object as Stripe.Subscription
        );
        break;
      case "customer.subscription.deleted":
        await handleSubscriptionDeleted(
          event.data.object as Stripe.Subscription
        );
        break;
      default:
        break;
    }
    await markStripeEventProcessed(event.id);
  } catch (err) {
    console.error("[stripe webhook] handler error:", err);
    return NextResponse.json({ error: "Handler failed" }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}

async function isStripeEventProcessed(eventId: string): Promise<boolean> {
  if (!db) return false;
  const [row] = await db
    .select({ eventId: stripeProcessedEvents.eventId })
    .from(stripeProcessedEvents)
    .where(eq(stripeProcessedEvents.eventId, eventId))
    .limit(1);
  return Boolean(row);
}

async function markStripeEventProcessed(eventId: string): Promise<void> {
  if (!db) return;
  try {
    await db.insert(stripeProcessedEvents).values({ eventId });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (/unique|duplicate key/i.test(message)) return;
    throw err;
  }
}

async function handleCheckoutCompleted(session: Stripe.Checkout.Session) {
  if (!db) return;

  if (session.mode === "payment") {
    const orgId = session.metadata?.orgId ?? null;
    const invoiceId = session.metadata?.invoiceId ?? null;
    if (!orgId || !invoiceId) {
      console.warn("[stripe webhook] payment checkout missing metadata");
      return;
    }
    const amount = session.amount_total ?? 0;
    if (amount <= 0) return;

    const paymentIntentId =
      typeof session.payment_intent === "string"
        ? session.payment_intent
        : session.payment_intent?.id ?? null;
    if (paymentIntentId) {
      const [prior] = await db
        .select({ id: invoicePayments.id })
        .from(invoicePayments)
        .where(eq(invoicePayments.stripePaymentIntentId, paymentIntentId))
        .limit(1);
      if (prior) return;
    }

    const [existing] = await db
      .select({ amountPaidCents: invoices.amountPaidCents, totalCents: invoices.totalCents })
      .from(invoices)
      .where(eq(invoices.id, invoiceId))
      .limit(1);
    if (!existing) return;

    const newPaid = existing.amountPaidCents + amount;
    const status =
      newPaid >= existing.totalCents ? "paid" : "partially_paid";

    try {
      await db.insert(invoicePayments).values({
        orgId,
        invoiceId,
        amountCents: amount,
        method: "stripe",
        stripePaymentIntentId: paymentIntentId,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (paymentIntentId && /unique|duplicate key/i.test(message)) return;
      throw err;
    }
    await db
      .update(invoices)
      .set({
        amountPaidCents: newPaid,
        status,
        paidAt: status === "paid" ? new Date() : null,
        updatedAt: new Date(),
      })
      .where(eq(invoices.id, invoiceId));
    return;
  }

  if (session.mode !== "subscription") return;

  const orgId =
    session.metadata?.orgId ??
    session.client_reference_id ??
    null;
  if (!orgId) {
    console.warn("[stripe webhook] checkout.session.completed missing orgId");
    return;
  }

  const customerId =
    typeof session.customer === "string"
      ? session.customer
      : session.customer?.id ?? null;
  const subscriptionId =
    typeof session.subscription === "string"
      ? session.subscription
      : session.subscription?.id ?? null;

  await db
    .update(organizations)
    .set({
      ...(customerId ? { stripeCustomerId: customerId } : {}),
      ...(subscriptionId ? { stripeSubscriptionId: subscriptionId } : {}),
      billingStatus: "active",
    })
    .where(eq(organizations.id, orgId));
}

async function handleSubscriptionUpdated(sub: Stripe.Subscription) {
  if (!db) return;

  const orgId = sub.metadata?.orgId ?? null;
  const status = mapStripeSubscriptionStatus(sub.status);
  const customerId =
    typeof sub.customer === "string" ? sub.customer : sub.customer?.id ?? null;

  if (orgId) {
    await db
      .update(organizations)
      .set({
        stripeSubscriptionId: sub.id,
        billingStatus: status,
        ...(customerId ? { stripeCustomerId: customerId } : {}),
      })
      .where(eq(organizations.id, orgId));
    return;
  }

  // Fallback: match by subscription or customer id (idempotent upsert of status).
  const [bySub] = await db
    .select({ id: organizations.id })
    .from(organizations)
    .where(eq(organizations.stripeSubscriptionId, sub.id))
    .limit(1);

  if (bySub) {
    await db
      .update(organizations)
      .set({ billingStatus: status })
      .where(eq(organizations.id, bySub.id));
    return;
  }

  if (customerId) {
    await db
      .update(organizations)
      .set({
        stripeSubscriptionId: sub.id,
        billingStatus: status,
      })
      .where(eq(organizations.stripeCustomerId, customerId));
  }
}

async function handleSubscriptionDeleted(sub: Stripe.Subscription) {
  if (!db) return;

  const orgId = sub.metadata?.orgId ?? null;
  if (orgId) {
    await db
      .update(organizations)
      .set({
        stripeSubscriptionId: sub.id,
        billingStatus: "canceled",
      })
      .where(eq(organizations.id, orgId));
    return;
  }

  await db
    .update(organizations)
    .set({ billingStatus: "canceled" })
    .where(eq(organizations.stripeSubscriptionId, sub.id));
}
