import Image from "next/image";
import { Button } from "@/components/ui/button";
import { JobListDemo } from "@/components/marketing/job-list-demo";
import { LeadForm } from "@/components/marketing/lead-form";
import { MarketingDemoLink } from "@/components/marketing/marketing-demo-link";
import { MarketingFooter } from "@/components/marketing/marketing-footer";
import { MarketingHeader } from "@/components/marketing/marketing-header";
import { MarketingRoot } from "@/components/marketing/marketing-root";

const ALSO = [
  {
    title: "Receiving",
    body: "Log what arrives with photos, a count and a rack location.",
  },
  {
    title: "Dispatch",
    body: "Today’s and tomorrow’s runs, with the truck and crew on each one.",
  },
  {
    title: "Billing",
    body: "Monthly storage invoices drafted for you to check and send.",
  },
] as const;

export function MarketingHome() {
  return (
    <MarketingRoot>
      <MarketingHeader brandHref="#top" brandAnchor />

      <main id="top" className="m-page-main">
        <section className="m-site-wrap m-home-top">
          <h1 className="m-home-title">
            Know what’s on the rack, on the truck, and still out after strike.
          </h1>
          <div>
            <p className="m-home-lead mb-6">
              Inventory, trucks, crew and storage billing for event and scenic
              warehouses.
            </p>
            <Button asChild className="m-home-btn">
              <MarketingDemoLink>Try the live demo</MarketingDemoLink>
            </Button>
          </div>
        </section>

        <section className="m-site-wrap" aria-label="Sample job">
          <JobListDemo />
        </section>

        <section className="m-site-wrap m-home-also">
          {ALSO.map((item) => (
            <div key={item.title}>
              <h2>{item.title}</h2>
              <p>{item.body}</p>
            </div>
          ))}
        </section>

        <section className="m-home-portal">
          <div className="m-site-wrap m-home-split">
            <div className="m-home-portal-copy">
              <h2 className="m-home-heading">
                Clients can check their own inventory.
              </h2>
              <p className="m-home-lead mt-4">
                They log in to a portal with your logo and see their items, jobs
                and invoices.
              </p>
            </div>
            <Image
              src="/marketing/client-portal.webp"
              alt="Client portal with the warehouse’s own logo, showing a client their stored items"
              width={1200}
              height={900}
              className="m-home-shot"
              sizes="(max-width: 1023px) 100vw, 640px"
            />
          </div>
        </section>

        <section id="request-access" className="m-home-ask">
          <div className="m-site-wrap m-home-split">
            <div>
              <h2 className="m-home-heading">Request a pilot</h2>
              <p className="m-home-lead mt-4">
                Send us your inventory spreadsheet and we’ll set up your
                workspace. We quote each warehouse after a short call.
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
