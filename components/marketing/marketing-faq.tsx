import {
  marketingDemoHref,
} from "@/lib/marketing/northline-public-demo-link";

const tourHref = marketingDemoHref();

const FAQ = [
  {
    q: "Can I sign up on my own?",
    a: "We onboard shops with a short conversation first — no credit card on the marketing site. Request a pilot below or email hello@logiparty.com. Hands-on setup is included: we import your inventory spreadsheet and configure roles, clients, and branding with you.",
  },
  {
    q: "Do my clients see Logiparty?",
    a: "No. Staff and clients work on your branded web address with your logo and color. Logiparty only appears on this public site and the shared sign-in page where your team finds their workspace.",
  },
  {
    q: "How does pricing work?",
    a: "We quote per warehouse based on your team size, job volume, and portal needs — not per-seat list prices on the website. The Founding Pilot includes guided onboarding before you commit to a subscription.",
  },
  {
    q: "What happens on a live job?",
    a: "When a job moves to upcoming or ready, assigned client inventory and fleet lock to that job until load-out ends. Loaded quantities, pull lists, and return check-in stay on one run sheet.",
  },
  {
    q: "Can I try it without talking to you?",
    a: `Yes. The live demo at try.logiparty.com gives you a private copy of a sample warehouse (Northline Logistics) — jobs, receiving, dispatch, strike return, and the client portal. Open it at ${tourHref} (no login).`,
  },
] as const;

export function MarketingFaq() {
  return (
    <section id="faq" className="m-panel m-rise p-5 sm:p-6">
      <h2 className="m-section-title">FAQ</h2>
      <dl className="mt-5 divide-y divide-[var(--m-line)]">
        {FAQ.map((item) => (
          <div key={item.q} className="py-4 first:pt-0 last:pb-0">
            <dt className="text-sm font-semibold text-[var(--m-fg)]">{item.q}</dt>
            <dd className="mt-2 text-sm leading-relaxed text-[var(--m-muted)]">
              {item.a}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}