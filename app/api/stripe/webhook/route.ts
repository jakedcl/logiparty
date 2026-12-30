import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { db } from "@/lib/db";
import {
  organizations,
  stripeProcessedEvents,
} from "@/lib/db/schema";
import { refreshInvoicePaymentLink } from "@/lib/commercial/payment-link";
import { settleStripePayment } from "@/lib/commercial/stripe-payment";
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
      case "checkout.session.async_payment_succeeded":
        await handleCheckoutCompleted(
          event.data.object as Stripe.Checkout.Session
        );
        break;
      case "checkout.session.async_payment_failed":
        await handleAsyncPaymentFailed(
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
  await db
    .insert(stripeProcessedEvents)
    .values({ eventId })
    .onConflictDoNothing();
}

const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** The invoice a payment-mode checkout was created for (see payment-link.ts). */
function invoiceRef(session: Stripe.Checkout.Session) {
  const orgId = session.metadata?.orgId ?? "";
  const invoiceId = session.metadata?.invoiceId ?? "";
  if (!UUID_RE.test(orgId) || !UUID_RE.test(invoiceId)) return null;
  return { orgId, invoiceId };
}

function paymentLinkId(session: Stripe.Checkout.Session): string | null {
  return typeof session.payment_link === "string"
    ? session.payment_link
    : session.payment_link?.id ?? null;
}

/**
 * Money for an invoice. Bank debits complete the checkout as `unpaid` first and
 * send `async_payment_succeeded` once the funds arrive, so only `paid` counts.
 */
async function handleInvoicePayment(session: Stripe.Checkout.Session) {
  if (session.payment_status !== "paid") return;
  const amountCents = session.amount_total ?? 0;
  if (amountCents <= 0) return;

  const ref = invoiceRef(session);
  if (!ref) {
    // Not a checkout this app made (or its metadata was edited in Stripe).
    // Retrying cannot help, so acknowledge it and leave a trace.
    console.error(
      `[stripe webhook] paid checkout ${session.id} has no usable invoice metadata`
    );
    return;
  }

  const outcome = await settleStripePayment({
    ...ref,
    amountCents,
    currency: session.currency ?? "",
    // Always set for paid sessions; the session id is as unique if it is not.
    paymentId:
      typeof session.payment_intent === "string"
        ? session.payment_intent
        : session.payment_intent?.id ?? session.id,
  });
  // A repeat only finishes link cleanup that a crash may have skipped.
  await refreshInvoicePaymentLink({
    ...ref,
    onlyIfLinkId:
      outcome === "duplicate" ? paymentLinkId(session) ?? "" : undefined,
  });
}

/** The single-use link is spent although no money came, so issue a new one. */
async function handleAsyncPaymentFailed(session: Stripe.Checkout.Session) {
  const ref = session.mode === "payment" ? invoiceRef(session) : null;
  if (!ref) return;
  await refreshInvoicePaymentLink({
    ...ref,
    onlyIfLinkId: paymentLinkId(session) ?? "",
  });
}

async function handleCheckoutCompleted(session: Stripe.Checkout.Session) {
  if (!db) return;

  if (session.mode === "payment") {
    await handleInvoicePayment(session);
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
