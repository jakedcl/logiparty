import Link from "next/link";
import { MarketingDemoLink } from "@/components/marketing/marketing-demo-link";
import { MarketingShell } from "@/components/marketing/marketing-shell";
import { marketingMetadata } from "@/lib/marketing/metadata";

export const metadata = marketingMetadata({
  title: "Pricing — Logiparty",
  description:
    "Custom pricing per warehouse with a Founding Pilot: hands-on onboarding, inventory spreadsheet import, and storage billing setup.",
  path: "/pricing",
});

export const revalidate = 3600;

const INCLUDED = [
  "Your own branded web address and client portal",
  "Staff dashboard — jobs, dispatch, inventory, fleet, crew, and reports",
  "Inbound receiving with photos and catalog photos per SKU",
  "Warehouse rack / aisle locations on stored items",
  "Printable pull and pack lists; today / tomorrow dispatch",
  "Strike return check-in and out-now / returning-late tracking",
  "Monthly storage and handling invoice drafting",
  "CSV import and export for catalogs; invoice CSV for bookkeeping",
  "Client portal with stored inventory and downloadable CSV reports",
  "Inventory and fleet locks while jobs are live",
] as const;

const ONBOARDING = [
  "Founding Pilot: we import your current inventory spreadsheet with you",
  "Client companies and portal contacts configured on your workspace",
  "Custom storage and handling rates for quotes and recurring billing",
] as const;

export default function PricingPage() {
  return (
    <MarketingShell>
      <p className="text-sm font-semibold text-[var(--m-accent)]">Pricing</p>
      <h1 className="m-section-title mt-2 text-2xl sm:text-3xl">
        Quoted for your warehouse — not per-seat list prices
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-[var(--m-muted)]">
        Every shop runs different clients, storage deals, and truck counts. We
        scope pricing to your operation after a short conversation — no public
        dollar figures on this page, and requesting access does not start a
        subscription.
      </p>

      <section className="mt-8 rounded-lg border border-[var(--m-line)] bg-[var(--surface)]/40 p-5 sm:p-6">
        <h2 className="text-base font-semibold text-[var(--m-fg)]">
          Founding Pilot
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[var(--m-muted)]">
          Hands-on onboarding for shops moving off spreadsheets. We configure
          your workspace together: import your inventory export, set up client
          portal contacts, walk through receiving, dispatch, strike return, and
          monthly storage invoice drafts, then agree on ongoing pricing before
          you commit.
        </p>
        <Link href="/#request-access" className="m-nav-link-strong mt-4 inline-block text-sm">
          Request a pilot →
        </Link>
      </section>

      <div className="mt-8 grid gap-6 sm:grid-cols-2">
        <section className="rounded-lg border border-[var(--m-line)] p-4">
          <h2 className="text-sm font-semibold text-[var(--m-fg)]">Included</h2>
          <ul className="mt-3 space-y-2 text-sm leading-relaxed text-[var(--m-muted)]">
            {INCLUDED.map((item) => (
              <li key={item} className="flex gap-2">
                <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[var(--m-accent)]" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="rounded-lg border border-[var(--m-line)] p-4">
          <h2 className="text-sm font-semibold text-[var(--m-fg)]">Onboarding</h2>
          <ul className="mt-3 space-y-2 text-sm leading-relaxed text-[var(--m-muted)]">
            {ONBOARDING.map((item) => (
              <li key={item} className="flex gap-2">
                <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[var(--m-accent)]" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <p className="mt-8 text-sm leading-relaxed text-[var(--m-muted)]">
        <span className="font-semibold text-[var(--m-fg)]">What happens next?</span>{" "}
        We review your request, talk through your workflow on a call, and send a
        quote that matches your volume and portal needs. You can also explore the
        product first in the live demo — same warehouse features, sample Northline
        data, no login.
      </p>

      <div className="mt-10 flex flex-wrap gap-3">
        <Link href="/#request-access" className="m-nav-link-strong text-sm">
          Request a pilot
        </Link>
        <MarketingDemoLink className="m-nav-link text-sm">
          Try the live demo
        </MarketingDemoLink>
        <Link href="/#faq" className="m-nav-link text-sm">
          Read FAQ
        </Link>
        <a href="mailto:hello@logiparty.com" className="m-nav-link text-sm">
          hello@logiparty.com
        </a>
      </div>
    </MarketingShell>
  );
}