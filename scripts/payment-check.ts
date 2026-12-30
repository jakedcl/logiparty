/**
 * Integration check for applyInvoicePayment and the Stripe webhook against a
 * real database. Stripe itself is stubbed; nothing is sent to it.
 * Run: DATABASE_URL=<throwaway branch or local Postgres> npx tsx scripts/payment-check.ts
 * Creates and removes its own invoices in the `test` org. Never run it
 * against production.
 */
import { eq, like } from "drizzle-orm";
import { useLocalPostgres as connectLocalPostgres } from "./use-local-postgres";

async function main() {
  // Fake keys, and no email key: this must never reach a real account.
  process.env.STRIPE_SECRET_KEY = "sk_test_payment_check";
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_payment_check";
  process.env.STRIPE_PRICE_ID = "price_payment_check";
  delete process.env.RESEND_API_KEY;
  const closeLocal = connectLocalPostgres();
  const { db } = await import("../lib/db");
  const schema = await import("../lib/db/schema");
  const { applyInvoicePayment } = await import("../lib/commercial/apply-payment");
  const { refreshInvoicePaymentLink } = await import("../lib/commercial/payment-link");
  const { getStripe } = await import("../lib/stripe");
  const { POST } = await import("../app/api/stripe/webhook/route");
  if (!db) throw new Error("DATABASE_URL required");

  const [org] = await db.select().from(schema.organizations)
    .where(eq(schema.organizations.slug, "test")).limit(1);
  if (!org) throw new Error("org `test` not found");
  const [company] = await db.select().from(schema.clientCompanies)
    .where(eq(schema.clientCompanies.orgId, org.id)).limit(1);
  if (!company) throw new Error("no client company in org `test`");

  const stamp = Date.now();
  const ids: string[] = [];
  const makeInvoice = async (n: string, status: "draft" | "sent" | "void") => {
    const [inv] = await db!.insert(schema.invoices).values({
      orgId: org.id,
      clientCompanyId: company.id,
      invoiceNumber: `ZZ-${stamp}-${n}`,
      status,
      dueDate: "2030-01-01",
      totalCents: 100000,
    }).returning();
    ids.push(inv.id);
    return inv;
  };
  const read = async (id: string) =>
    (await db!.select().from(schema.invoices).where(eq(schema.invoices.id, id)))[0];
  const payments = async (id: string) =>
    (await db!.select().from(schema.invoicePayments).where(eq(schema.invoicePayments.invoiceId, id))).length;
  const results: string[] = [];
  const expect = (ok: boolean, label: string) => results.push((ok ? "PASS " : "FAIL ") + label);
  const rejects = async (p: Promise<unknown>, re: RegExp) => {
    try { await p; return false; } catch (e) { return re.test(e instanceof Error ? e.message : String(e)); }
  };

  try {
    const inv = await makeInvoice("a", "sent");
    const r1 = await applyInvoicePayment({ orgId: org.id, invoiceId: inv.id, amountCents: 25000, method: "other" });
    expect(r1.status === "partially_paid" && r1.amountPaidCents === 25000, "partial payment -> partially_paid");
    expect((await read(inv.id)).paidAt === null, "paid_at stays null while partially paid");

    expect(await rejects(applyInvoicePayment({ orgId: org.id, invoiceId: inv.id, amountCents: 80000, method: "other" }), /exceeds the balance/), "overpayment rejected");
    expect(await rejects(applyInvoicePayment({ orgId: org.id, invoiceId: inv.id, amountCents: 0, method: "other" }), /greater than zero/), "zero rejected");
    expect(await rejects(applyInvoicePayment({ orgId: org.id, invoiceId: inv.id, amountCents: -5, method: "other" }), /greater than zero/), "negative rejected");

    const r2 = await applyInvoicePayment({ orgId: org.id, invoiceId: inv.id, amountCents: 75000, method: "other" });
    const after = await read(inv.id);
    expect(r2.status === "paid" && after.status === "paid" && after.paidAt !== null && after.amountPaidCents === 100000, "balance payment -> paid, paid_at set");
    expect(await payments(inv.id) === 2, "exactly the 2 accepted payments were recorded");
    expect(await rejects(applyInvoicePayment({ orgId: org.id, invoiceId: inv.id, amountCents: 1, method: "other" }), /paid invoice/), "no payment on a paid invoice");

    const { markOverdueInvoices } = await import("../lib/commercial/overdue");
    const { GET: cron } = await import("../app/api/cron/auto-ready/route");
    const lateInv = await makeInvoice("late", "sent");
    await db.update(schema.invoices).set({ dueDate: "2020-01-15" }).where(eq(schema.invoices.id, lateInv.id));
    await markOverdueInvoices(org.id, new Date("2020-01-16T04:00:00Z")); // still Jan 15 in New York
    expect((await read(lateInv.id)).status === "sent", "not overdue on the due date (New York)");
    process.env.CRON_SECRET = "payment-check";
    const callCron = (secret: string) =>
      cron(new Request("http://localhost/api/cron/auto-ready", { headers: { authorization: `Bearer ${secret}` } }));
    expect((await callCron("wrong")).status === 401 && (await read(lateInv.id)).status === "sent", "cron rejects a wrong secret");
    const cronRes = await callCron("payment-check");
    expect(cronRes.status === 200 && (await read(lateInv.id)).status === "overdue", `cron marks it overdue ${JSON.stringify(await cronRes.json())}`);
    const latePart = await applyInvoicePayment({ orgId: org.id, invoiceId: lateInv.id, amountCents: 40000, method: "other" });
    expect(latePart.status === "overdue", "part payment keeps it overdue");
    const settledLate = await applyInvoicePayment({ orgId: org.id, invoiceId: lateInv.id, amountCents: 60000, method: "other" });
    expect(settledLate.status === "paid" && await markOverdueInvoices(org.id) === 0, "paying the rest marks it paid and it stays paid");

    const draft = await makeInvoice("b", "draft");
    expect(await rejects(applyInvoicePayment({ orgId: org.id, invoiceId: draft.id, amountCents: 100, method: "other" }), /draft invoice/), "no payment on a draft");
    expect(await payments(draft.id) === 0, "rejected payment wrote no payment row");

    expect(await rejects(applyInvoicePayment({ orgId: org.id, invoiceId: "00000000-0000-4000-8000-0000000000aa", amountCents: 100, method: "other" }), /not found/), "unknown invoice rejected");

    const race = await makeInvoice("c", "sent");
    const settled = await Promise.allSettled([
      applyInvoicePayment({ orgId: org.id, invoiceId: race.id, amountCents: 60000, method: "other" }),
      applyInvoicePayment({ orgId: org.id, invoiceId: race.id, amountCents: 60000, method: "other" }),
    ]);
    const won = settled.filter((s) => s.status === "fulfilled").length;
    const raced = await read(race.id);
    expect(won === 1 && raced.amountPaidCents === 60000 && (await payments(race.id)) === 1,
      `two concurrent 60% payments: exactly one wins (won=${won}, paid=${raced.amountPaidCents})`);

    // --- Stripe webhook ---
    const stripe = getStripe()!;
    const links = new Map<string, { amount: number; active: boolean }>();
    const byKey = new Map<string, string>();
    stripe.paymentLinks.create = (async (
      params: { line_items: { price_data: { unit_amount: number } }[] },
      options: { idempotencyKey: string }
    ) => {
      const id = byKey.get(options.idempotencyKey) ?? `plink_${stamp}_${links.size}`;
      if (!links.has(id)) links.set(id, { amount: params.line_items[0].price_data.unit_amount, active: true });
      byKey.set(options.idempotencyKey, id);
      return { id, url: `https://stripe.invalid/${id}` };
    }) as unknown as typeof stripe.paymentLinks.create;
    stripe.paymentLinks.update = (async (id: string, params: { active: boolean }) => {
      const link = links.get(id);
      if (link) link.active = params.active;
      return { id };
    }) as unknown as typeof stripe.paymentLinks.update;

    let n = 0;
    const checkout = (invoiceId: string, amount: number, extra: Record<string, unknown> = {}) => ({
      id: `cs_${stamp}_${++n}`,
      object: "checkout.session",
      mode: "payment",
      payment_status: "paid",
      amount_total: amount,
      currency: "usd",
      payment_intent: `pi_${stamp}_${n}`,
      payment_link: null,
      metadata: { orgId: org.id, invoiceId },
      ...extra,
    });
    const deliver = async (
      session: ReturnType<typeof checkout>,
      type = "checkout.session.completed",
      eventId = `evt_${stamp}_${++n}`
    ) => {
      const payload = JSON.stringify({ id: eventId, object: "event", type, data: { object: session } });
      const signature = stripe.webhooks.generateTestHeaderString({ payload, secret: process.env.STRIPE_WEBHOOK_SECRET! });
      const res = await POST(new Request("http://localhost/api/stripe/webhook", {
        method: "POST", body: payload, headers: { "stripe-signature": signature },
      }));
      return res.status;
    };
    const flags = async (paymentIntent: unknown) =>
      (await db!.select().from(schema.activityLogs).where(eq(schema.activityLogs.orgId, org.id)))
        .filter((l) => l.metadata?.stripePaymentId === paymentIntent);

    const s1 = await makeInvoice("s1", "sent");
    const pay1 = checkout(s1.id, 40000);
    expect(await deliver(pay1, undefined, `evt_${stamp}_same`) === 200 && await deliver(pay1, undefined, `evt_${stamp}_same`) === 200, "stripe: same event twice acknowledged");
    expect(await deliver(pay1) === 200, "stripe: retry after a crash before the event was marked (new event, same intent) acknowledged");
    let row = await read(s1.id);
    expect(row.amountPaidCents === 40000 && row.status === "partially_paid" && await payments(s1.id) === 1, "stripe: counted once");
    expect(links.get(row.stripePaymentLinkId!)?.amount === 60000, "stripe: new link charges only the remaining balance");

    const rest = checkout(s1.id, 60000, { payment_link: row.stripePaymentLinkId });
    const codes = await Promise.all([1, 2, 3, 4, 5].map(() => deliver(rest)));
    row = await read(s1.id);
    expect(codes.every((c) => c === 200) && row.amountPaidCents === 100000 && row.status === "paid" && row.paidAt !== null && await payments(s1.id) === 2, `stripe: 5 concurrent deliveries count once (${codes})`);
    expect((await flags(rest.payment_intent)).length === 0, "stripe: concurrent duplicates are not flagged for review");
    expect(row.stripePaymentLinkUrl === null && [...links.values()].every((l) => !l.active), "stripe: paid invoice has no live link");

    const part = await makeInvoice("s2", "sent");
    const partial = checkout(part.id, 30000);
    const sameEvent = `evt_${stamp}_race`;
    const partCodes = await Promise.all([1, 2, 3, 4, 5].map(() => deliver(partial, undefined, sameEvent)));
    row = await read(part.id);
    expect(partCodes.every((c) => c === 200) && row.amountPaidCents === 30000 && await payments(part.id) === 1, `stripe: 5 concurrent copies of one partial payment event count once (${partCodes})`);

    const late = await makeInvoice("s3", "sent");
    await refreshInvoicePaymentLink({ orgId: org.id, invoiceId: late.id });
    const firstLink = (await read(late.id)).stripePaymentLinkId!;
    await applyInvoicePayment({ orgId: org.id, invoiceId: late.id, amountCents: 70000, method: "other" });
    await refreshInvoicePaymentLink({ orgId: org.id, invoiceId: late.id });
    row = await read(late.id);
    expect(links.get(firstLink)?.active === false && links.get(row.stripePaymentLinkId!)?.amount === 30000, "manual payment replaces the link with one for the balance");
    const tooMuch = checkout(late.id, 100000, { payment_link: firstLink });
    const lateCodes = await Promise.all([1, 2, 3].map(() => deliver(tooMuch)));
    row = await read(late.id);
    expect(lateCodes.every((c) => c === 200) && row.amountPaidCents === 170000 && row.status === "paid" && await payments(late.id) === 2, `stripe: money over the balance is recorded once, no 500 (${lateCodes})`);
    expect((await flags(tooMuch.payment_intent)).length === 1, "stripe: overpayment flagged exactly once");

    const voided = await makeInvoice("s4", "void");
    const onVoid = checkout(voided.id, 100000);
    expect(await deliver(onVoid) === 200 && await deliver(onVoid) === 200, "stripe: payment on a void invoice acknowledged");
    row = await read(voided.id);
    expect(row.status === "void" && row.amountPaidCents === 100000 && await payments(voided.id) === 1 && (await flags(onVoid.payment_intent)).length === 1, "stripe: void invoice stays void, money recorded and flagged");

    const eur = await makeInvoice("s5", "sent");
    const wrongCurrency = checkout(eur.id, 100000, { currency: "eur" });
    expect(await deliver(wrongCurrency) === 200 && await deliver(wrongCurrency) === 200, "stripe: wrong currency acknowledged");
    expect((await read(eur.id)).amountPaidCents === 0 && await payments(eur.id) === 0 && (await flags(wrongCurrency.payment_intent)).length === 1, "stripe: wrong currency not counted, flagged once");

    const ach = await makeInvoice("s6", "sent");
    await refreshInvoicePaymentLink({ orgId: org.id, invoiceId: ach.id });
    const achLink = (await read(ach.id)).stripePaymentLinkId!;
    const pending = checkout(ach.id, 100000, { payment_status: "unpaid", payment_link: achLink });
    await deliver(pending);
    expect((await read(ach.id)).amountPaidCents === 0, "stripe: unpaid checkout is not counted");
    await deliver(pending, "checkout.session.async_payment_failed");
    row = await read(ach.id);
    expect(row.stripePaymentLinkId !== achLink && links.get(row.stripePaymentLinkId!)?.active === true, "stripe: failed bank debit gets a fresh link");
    await deliver({ ...pending, payment_status: "paid" }, "checkout.session.async_payment_succeeded");
    expect((await read(ach.id)).status === "paid", "stripe: async success marks it paid");

    const [other] = await db.insert(schema.organizations).values({ name: "ZZ other", slug: `zz-${stamp}` }).returning();
    try {
      const mine = await makeInvoice("s7", "sent");
      const crossed = checkout(mine.id, 100000, { metadata: { orgId: other.id, invoiceId: mine.id } });
      expect(await deliver(crossed) === 200 && (await read(mine.id)).amountPaidCents === 0, "stripe: another org's metadata cannot pay this invoice");
      const missing = checkout("00000000-0000-4000-8000-0000000000aa", 100000);
      expect(await deliver(missing) === 200 && (await flags(missing.payment_intent)).length === 1, "stripe: unknown invoice flagged to the named org");
      expect(await deliver(checkout("not-a-uuid", 100000)) === 200, "stripe: broken metadata does not loop on 500s");
    } finally {
      await db.delete(schema.organizations).where(eq(schema.organizations.id, other.id));
    }
  } finally {
    await db.delete(schema.stripeProcessedEvents).where(like(schema.stripeProcessedEvents.eventId, `evt_${stamp}_%`));
    const logs = await db.select().from(schema.activityLogs).where(eq(schema.activityLogs.orgId, org.id));
    for (const log of logs) {
      if (String(log.metadata?.stripePaymentId ?? "").startsWith(`pi_${stamp}_`)) {
        await db.delete(schema.activityLogs).where(eq(schema.activityLogs.id, log.id));
      }
    }
    for (const id of ids) {
      await db.delete(schema.invoicePayments).where(eq(schema.invoicePayments.invoiceId, id));
      await db.delete(schema.invoices).where(eq(schema.invoices.id, id));
    }
  }
  await closeLocal();
  console.log(results.join("\n"));
  if (results.some((r) => r.startsWith("FAIL"))) process.exit(1);
}

main().catch((err) => { console.error(err); process.exit(1); });
