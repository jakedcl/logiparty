import Image from "next/image";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { CommercialFlow } from "@/components/marketing/commercial-flow";
import { FeatureShowcase } from "@/components/marketing/feature-showcase";
import { LeadForm } from "@/components/marketing/lead-form";
import { MarketingFaq } from "@/components/marketing/marketing-faq";
import { MarketingFooter } from "@/components/marketing/marketing-footer";
import { MarketingHeader } from "@/components/marketing/marketing-header";
import { MarketingNavLinks } from "@/components/marketing/marketing-nav";
import { MarketingRoot } from "@/components/marketing/marketing-root";
import { MarketingDemoLink } from "@/components/marketing/marketing-demo-link";
import { marketingDemoHref } from "@/lib/marketing/northline-public-demo-link";

const SECURITY_POINTS = [
  "Your company’s data stays in its own workspace — not mixed with other shops.",
  "Managers, warehouse crew, drivers, and client contacts each see what their role allows.",
  "Client logins only show their company’s jobs, stored gear, quotes, and invoices.",
  "Job documents and receiving photos use private storage with time-limited download links.",
] as const;

const ONBOARDING = [
  {
    title: "Walk your floor with us",
    body: "How you receive scenic and props, how trucks roll, and how clients expect monthly storage to show up on an invoice.",
  },
  {
    title: "We import your spreadsheet",
    body: "Send your current inventory export. We load client SKUs, locations, and portal contacts and put your logo on the workspace.",
  },
  {
    title: "Run one real job together",
    body: "Receive, pull, dispatch, strike return, and draft storage billing on a job your team recognizes before you rely on it daily.",
  },
] as const;

export function MarketingHome() {
  const tourHref = marketingDemoHref();

  return (
    <MarketingRoot>
      <MarketingHeader brandHref="#top" brandAnchor>
        <MarketingNavLinks />
      </MarketingHeader>

      <main id="top" className="relative z-10 px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <div className="mx-auto max-w-6xl space-y-8 sm:space-y-12">
          <section className="m-hero p-6 sm:p-10 lg:p-12">
            <div className="m-hero-split">
              <div>
                <p className="m-eyebrow">
                  For event-logistics, scenic, prop-storage, and production-trucking
                  shops
                </p>
                <h1 className="m-hero-title mt-4">
                  Know what&apos;s on the rack, on the truck, and still out after
                  strike.
                </h1>
                <p className="mt-5 max-w-xl text-base leading-relaxed text-[var(--m-muted)] sm:text-lg">
                  LogiParty replaces the text threads and side spreadsheets you
                  use to run warehouse receiving, pull lists, dispatch, strike
                  return, and monthly storage billing — with one workspace your
                  clients can log into under your brand.
                </p>
                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <Button asChild className="px-5 py-3 text-sm">
                    <a href={tourHref} rel="noopener noreferrer">
                      Try the live demo <span aria-hidden>→</span>
                    </a>
                  </Button>
                  <Button asChild variant="outline" className="px-5 py-3 text-sm">
                    <a href="#request-access">Request a pilot</a>
                  </Button>
                </div>
                <p className="mt-4 text-xs leading-relaxed text-[var(--m-muted)]">
                  Hands-on setup included — we&apos;ll import your inventory
                  spreadsheet for you · No login needed for the demo
                </p>
              </div>
              <HeroProductPreview />
            </div>
          </section>

          <section id="about" className="m-panel m-rise m-rise-1 p-5 sm:p-6">
            <p className="m-eyebrow mb-3">Built for your warehouse loop</p>
            <h2 className="m-section-title">
              Receive, store, stage, deliver, strike, return, bill.
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--m-muted)] sm:text-base">
              You warehouse client-owned scenic and props, roll production trucks
              to venues and festivals, and crew load-in and strike. When a show
              ends, pieces go missing, damage claims land in email, and monthly
              storage fees are easy to forget until the client asks for a
              reconciliation.
            </p>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--m-muted)] sm:text-base">
              LogiParty ties receiving photos, rack locations, job pull lists,
              dispatch, strike return check-in, and storage invoice drafts to
              the same job — so the office, the floor, and the road are looking
              at one run sheet.
            </p>
          </section>

          <section className="m-panel m-rise m-rise-1 p-5 sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="m-eyebrow mb-3">What ships today</p>
                <h2 className="m-section-title">The warehouse work you already do — logged.</h2>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-[var(--m-muted)]">
                  Screenshots use sample data from Northline Logistics. Open the
                  live demo to click through the same flows on your own sandbox
                  copy.
                </p>
              </div>
              <MarketingDemoLink className="m-nav-link-strong text-sm">
                Try the live demo →
              </MarketingDemoLink>
            </div>
            <div className="mt-6">
              <FeatureShowcase />
            </div>
          </section>

          <section id="how" className="m-panel m-rise m-rise-2 p-5 sm:p-6">
            <h2 className="m-section-title">How it works</h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-[var(--m-muted)]">
              One connected loop from inbound receipt to monthly storage invoice
              — on your own branded web address and client portal.
            </p>
            <div className="mt-5">
              <CommercialFlow />
            </div>
          </section>

          <section id="onboarding" className="m-panel p-5 sm:p-8">
            <p className="m-eyebrow mb-3">Founding Pilot</p>
            <h2 className="m-section-title">Low risk to get off spreadsheets.</h2>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--m-muted)] sm:text-base">
              We set up your workspace with you: import your inventory,
              configure clients and crew roles, and walk through receiving,
              dispatch, strike return, and storage billing on a real job pattern
              you recognize. Requesting a pilot does not start a subscription.
            </p>
            <ol className="mt-7 grid gap-6 sm:grid-cols-3">
              {ONBOARDING.map((step, index) => (
                <li key={step.title}>
                  <p className="m-eyebrow">0{index + 1}</p>
                  <h3 className="mt-2 font-semibold">{step.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--m-muted)]">
                    {step.body}
                  </p>
                </li>
              ))}
            </ol>
          </section>

          <MarketingFaq />

          <section id="security" className="m-panel m-rise m-rise-2 p-5 sm:p-6">
            <h2 className="m-section-title">Access that fits your team</h2>
            <ul className="mt-4 space-y-3 text-sm leading-relaxed text-[var(--m-muted)] sm:text-base">
              {SECURITY_POINTS.map((point) => (
                <li key={point} className="flex gap-2">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--m-accent)]" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </section>

          <section id="request-access" className="m-panel m-rise m-rise-3 p-5 sm:p-6">
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start">
              <div>
                <h2 className="m-section-title">Request a pilot</h2>
                <p className="mt-3 text-sm leading-relaxed text-[var(--m-muted)]">
                  Tell us about your shop — clients you warehouse for, how many
                  trucks and warehouse shifts you run, and whether clients need a
                  portal. We&apos;ll follow up to schedule a Founding Pilot.
                  Prefer email?{" "}
                  <a
                    href="mailto:hello@logiparty.com"
                    className="m-nav-link-strong"
                  >
                    hello@logiparty.com
                  </a>
                </p>
                <p className="mt-4 text-sm text-[var(--m-muted)] leading-relaxed">
                  Already onboarded?{" "}
                  <Link href="/login" className="m-nav-link-strong">
                    Find your workspace
                  </Link>
                  . Want a look first?{" "}
                  <MarketingDemoLink className="m-nav-link-strong">
                    Try the live demo
                  </MarketingDemoLink>
                  .
                </p>
              </div>
              <LeadForm />
            </div>
          </section>
        </div>
      </main>

      <MarketingFooter />
    </MarketingRoot>
  );
}

function HeroProductPreview() {
  return (
    <figure className="m-product-preview">
      <figcaption className="flex items-center justify-between gap-4 border-b border-[var(--m-line)] px-4 py-3 text-xs text-[var(--m-muted)]">
        <span className="font-semibold text-[var(--m-fg)]">Northline Logistics</span>
        <span>Sample workspace</span>
      </figcaption>
      <Image
        src="/marketing/dashboard.webp"
        alt="Northline Logistics staff dashboard with active and ready job counts and a needs-attention list"
        width={1024}
        height={640}
        className="h-auto w-full"
        sizes="(min-width: 1024px) 560px, (min-width: 900px) 50vw, 100vw"
        priority
      />
    </figure>
  );
}