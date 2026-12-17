import Link from "next/link";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CommercialFlow } from "@/components/marketing/commercial-flow";
import { FeatureShowcase } from "@/components/marketing/feature-showcase";
import { HeroProductPreview } from "@/components/marketing/hero-product-preview";
import { LeadForm } from "@/components/marketing/lead-form";
import { MarketingFaq } from "@/components/marketing/marketing-faq";
import { MarketingFooter } from "@/components/marketing/marketing-footer";
import { MarketingHeader } from "@/components/marketing/marketing-header";
import { MarketingNavLinks } from "@/components/marketing/marketing-nav";
import { MarketingRoot } from "@/components/marketing/marketing-root";
import { MarketingDemoLink } from "@/components/marketing/marketing-demo-link";
import { WarehouseLoopStrip } from "@/components/marketing/warehouse-loop-strip";
import { marketingDemoHref } from "@/lib/marketing/northline-public-demo-link";

const SECURITY_POINTS = [
  "Your company's data stays in its own workspace — not mixed with other shops.",
  "Managers, warehouse crew, drivers, and client contacts each see what their role allows.",
  "Client logins only show their company's jobs, stored gear, quotes, and invoices.",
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

      <main id="top" className="m-page-main">
        <section className="m-hero-section" aria-labelledby="hero-heading">
          <div className="m-site-wrap m-hero-layout">
            <div className="m-hero-copy">
              <p className="m-eyebrow">
                For event-logistics, scenic, prop-storage, and production-trucking
                shops
              </p>
              <h1 id="hero-heading" className="m-hero-title">
                Know what&apos;s on the rack, on the truck, and still out after
                strike.
              </h1>
              <p className="m-hero-lead">
                LogiParty replaces the text threads and side spreadsheets you
                use to run warehouse receiving, pull lists, dispatch, strike
                return, and monthly storage billing — with one workspace your
                clients can log into under your brand.
              </p>
              <div className="m-hero-ctas">
                <Button asChild className="m-hero-cta-primary">
                  <a href={tourHref} rel="noopener noreferrer">
                    Try the live demo <span aria-hidden>→</span>
                  </a>
                </Button>
                <Button asChild variant="outline" className="m-hero-cta-secondary">
                  <a href="#request-access">Request a pilot</a>
                </Button>
              </div>
              <p className="m-hero-note">
                <Check className="m-hero-note-icon" aria-hidden strokeWidth={2.5} />
                <span>
                  Hands-on setup included — we&apos;ll import your inventory
                  spreadsheet for you · No login needed for the demo
                </span>
              </p>
            </div>
            <div className="m-hero-stage">
              <HeroProductPreview />
            </div>
          </div>
          <div className="m-hero-strip">
            <div className="m-site-wrap">
              <WarehouseLoopStrip />
            </div>
          </div>
        </section>

        <section id="about" className="m-section">
          <div className="m-site-wrap m-section-inner">
            <h2 className="m-section-title">
              Receive, store, stage, deliver, strike, return, bill.
            </h2>
            <p className="m-section-lead">
              You warehouse client-owned scenic and props, roll production trucks
              to venues and festivals, and crew load-in and strike. When a show
              ends, pieces go missing, damage claims land in email, and monthly
              storage fees are easy to forget until the client asks for a
              reconciliation.
            </p>
            <p className="m-section-lead mt-4">
              LogiParty ties receiving photos, rack locations, job pull lists,
              dispatch, strike return check-in, and storage invoice drafts to
              the same job — so the office, the floor, and the road are looking
              at one run sheet.
            </p>
          </div>
        </section>

        <section className="m-section m-section-band">
          <div className="m-site-wrap m-section-inner">
            <div className="m-section-head">
              <div>
                <p className="m-eyebrow">What ships today</p>
                <h2 className="m-section-title mt-3">
                  The warehouse work you already do — logged.
                </h2>
                <p className="m-section-lead mt-3 max-w-xl">
                  Screenshots use sample data from Northline Logistics. Open the
                  live demo to click through the same flows on your own sandbox
                  copy.
                </p>
              </div>
              <MarketingDemoLink className="m-text-link mt-4 sm:mt-0">
                Try the live demo →
              </MarketingDemoLink>
            </div>
            <div className="mt-8">
              <FeatureShowcase />
            </div>
          </div>
        </section>

        <section id="how" className="m-section">
          <div className="m-site-wrap m-section-inner">
            <h2 className="m-section-title">How it works</h2>
            <p className="m-section-lead mt-3 max-w-xl">
              One connected loop from inbound receipt to monthly storage invoice
              — on your own branded web address and client portal.
            </p>
            <div className="mt-8">
              <CommercialFlow />
            </div>
          </div>
        </section>

        <section id="onboarding" className="m-section m-section-band">
          <div className="m-site-wrap m-section-inner">
            <p className="m-eyebrow">Founding Pilot</p>
            <h2 className="m-section-title mt-3">
              Low risk to get off spreadsheets.
            </h2>
            <p className="m-section-lead mt-3 max-w-2xl">
              We set up your workspace with you: import your inventory,
              configure clients and crew roles, and walk through receiving,
              dispatch, strike return, and storage billing on a real job pattern
              you recognize. Requesting a pilot does not start a subscription.
            </p>
            <ol className="mt-10 grid gap-8 sm:grid-cols-3">
              {ONBOARDING.map((step, index) => (
                <li key={step.title}>
                  <p className="m-step-eyebrow num">0{index + 1}</p>
                  <h3 className="mt-2 text-base font-semibold text-[var(--m-fg)]">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--m-muted)]">
                    {step.body}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="m-section">
          <div className="m-site-wrap">
            <MarketingFaq />
          </div>
        </section>

        <section id="security" className="m-section m-section-band">
          <div className="m-site-wrap m-section-inner">
            <h2 className="m-section-title">Access that fits your team</h2>
            <ul className="mt-6 space-y-3 text-sm leading-relaxed text-[var(--m-muted)] sm:text-base">
              {SECURITY_POINTS.map((point) => (
                <li key={point} className="flex gap-3">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--m-accent)]" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="request-access" className="m-section">
          <div className="m-site-wrap m-section-inner">
            <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start">
              <div>
                <h2 className="m-section-title">Request a pilot</h2>
                <p className="m-section-lead mt-3">
                  Tell us about your shop — clients you warehouse for, how many
                  trucks and warehouse shifts you run, and whether clients need a
                  portal. We&apos;ll follow up to schedule a Founding Pilot.
                  Prefer email?{" "}
                  <a
                    href="mailto:hello@logiparty.com"
                    className="m-text-link"
                  >
                    hello@logiparty.com
                  </a>
                </p>
                <p className="mt-4 text-sm text-[var(--m-muted)] leading-relaxed">
                  Already onboarded?{" "}
                  <Link href="/login" className="m-text-link">
                    Find your workspace
                  </Link>
                  . Want a look first?{" "}
                  <MarketingDemoLink className="m-text-link">
                    Try the live demo
                  </MarketingDemoLink>
                  .
                </p>
              </div>
              <LeadForm />
            </div>
          </div>
        </section>
      </main>

      <MarketingFooter />
    </MarketingRoot>
  );
}