import { Button } from "@/components/ui/button";
import { FeatureShowcase } from "@/components/marketing/feature-showcase";
import { HeroProductPreview } from "@/components/marketing/hero-product-preview";
import { LeadForm } from "@/components/marketing/lead-form";
import { MarketingDemoLink } from "@/components/marketing/marketing-demo-link";
import { MarketingFaq } from "@/components/marketing/marketing-faq";
import { MarketingFooter } from "@/components/marketing/marketing-footer";
import { MarketingHeader } from "@/components/marketing/marketing-header";
import { MarketingNavLinks } from "@/components/marketing/marketing-nav";
import { MarketingRoot } from "@/components/marketing/marketing-root";

const STEPS = [
  "Send us your spreadsheet.",
  "We set up your workspace.",
  "Run one real job on it.",
] as const;

export function MarketingHome() {
  return (
    <MarketingRoot>
      <MarketingHeader brandHref="#top" brandAnchor>
        <MarketingNavLinks />
      </MarketingHeader>

      <main id="top" className="m-page-main">
        <section className="m-hero-section" aria-labelledby="hero-heading">
          <div className="m-site-wrap m-hero-layout">
            <div className="m-hero-copy">
              <p className="m-eyebrow mb-3">
                For event logistics, scenic and production trucking shops
              </p>
              <h1 id="hero-heading" className="m-hero-title">
                Know what&apos;s on the rack, on the truck, and still out after
                strike.
              </h1>
              <p className="m-hero-lead">
                Receiving, pull lists, dispatch, returns and storage billing in
                one place, with a client portal under your brand.
              </p>
              <div className="m-hero-ctas">
                <Button asChild className="m-hero-cta-primary">
                  <MarketingDemoLink>
                    Try the live demo <span aria-hidden>→</span>
                  </MarketingDemoLink>
                </Button>
                <Button asChild variant="outline" className="m-hero-cta-secondary">
                  <a href="#request-access">Request a pilot</a>
                </Button>
              </div>
              <p className="m-hero-note">No login needed for the demo.</p>
            </div>
            <div className="m-hero-stage">
              <HeroProductPreview />
            </div>
          </div>
        </section>

        <section id="features" className="m-section m-section-band">
          <div className="m-site-wrap">
            <FeatureShowcase />
          </div>
        </section>

        <section id="onboarding" className="m-section">
          <div className="m-site-wrap">
            <h2 className="m-section-title">Getting started</h2>
            <ol className="m-start">
              {STEPS.map((step, index) => (
                <li key={step} className="m-start-item">
                  <span className="m-start-num num" aria-hidden>
                    {index + 1}
                  </span>
                  {step}
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="faq" className="m-section m-section-band">
          <div className="m-site-wrap">
            <MarketingFaq />
          </div>
        </section>

        <section id="request-access" className="m-section">
          <div className="m-site-wrap m-split">
            <div>
              <h2 className="m-section-title">Request a pilot</h2>
              <p className="m-feature-body">
                Tell us about your shop and we&apos;ll set up a call. Or email{" "}
                <a href="mailto:hello@logiparty.com" className="m-text-link">
                  hello@logiparty.com
                </a>
                .
              </p>
            </div>
            <LeadForm />
          </div>
        </section>
      </main>

      <MarketingFooter maxWidth="max-w-[75rem]" />
    </MarketingRoot>
  );
}
