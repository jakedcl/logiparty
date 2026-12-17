import Image from "next/image";

export const MARKETING_FEATURES = [
  {
    id: "job-detail",
    title: "Pull lists, dispatch, and return check-in on the job",
    body: "Printable pull/pack lists for the warehouse. Today and tomorrow dispatch for drivers. COI and venue requirements on the run sheet. After strike, log returned, missing, and damaged pieces — crew can attach proof-of-delivery and damage photos in the field.",
    image: "/marketing/job-detail.webp",
    alt: "Waterfront Festival job detail showing loaded inventory, fleet, and crew counts, with tabs for summary, locations, inventory, fleet, crew, and documents",
  },
  {
    id: "inventory",
    title: "Receive it, photograph it, put a location on it",
    body: "Log inbound receipts with photos and bump stored quantities. One catalog photo per SKU so pickers and clients recognize the piece. Rack and aisle text on each line. CSV import and export when you are moving catalogs from spreadsheets. Reports show what is out now and what is returning late.",
    image: "/marketing/inventory.webp",
    alt: "Client inventory catalog for Summit Brands listing SKUs, items, and quantities",
  },
  {
    id: "portal",
    title: "Clients see their gear — under your brand",
    body: "Your logo and colors on a dedicated client portal. They browse stored inventory, receipts, and locations; request jobs; approve quotes; and download a CSV inventory report — without calling your office for every count.",
    image: "/marketing/portal.webp",
    alt: "Client portal under Northline Logistics branding listing Summit Brands jobs with draft, upcoming, ready, and completed statuses",
  },
] as const;

const WAREHOUSE_LOOP = [
  {
    heading: "Inbound & catalog",
    items: [
      "Inbound receiving log with photos",
      "Catalog photo per stored item",
      "Warehouse rack / aisle location on each SKU",
      "CSV import for client inventory catalogs",
    ],
  },
  {
    heading: "Jobs & warehouse floor",
    items: [
      "Printable pull and pack lists per job",
      "Today / tomorrow dispatch view",
      "Job requirements checklist (COI, venue, delivery notes)",
      "Duplicate a job with new dates",
    ],
  },
  {
    heading: "Strike, fleet, and crew",
    items: [
      "Strike return check-in — returned, missing, damaged",
      "Out now and returning late reports",
      "Crew hours on assignments",
      "Proof-of-delivery and damage photos from crew",
    ],
  },
  {
    heading: "Billing & client visibility",
    items: [
      "Monthly storage invoice drafts for manager review",
      "Handling fees from receiving activity",
      "Invoice and payment CSV export for your bookkeeper",
      "Client portal inventory CSV download",
    ],
  },
] as const;

export function FeatureShowcase() {
  return (
    <div className="space-y-10">
      <p className="text-sm leading-relaxed text-[var(--m-muted)]">
        Sixteen warehouse features on one platform — receive, store, stage,
        deliver, strike, return, and bill recurring storage without juggling
        threads and side spreadsheets.
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        {WAREHOUSE_LOOP.map((group) => (
          <div
            key={group.heading}
            className="rounded-lg border border-[var(--m-line)] p-4"
          >
            <h3 className="text-sm font-semibold text-[var(--m-fg)]">
              {group.heading}
            </h3>
            <ul className="mt-3 space-y-2 text-sm leading-relaxed text-[var(--m-muted)]">
              {group.items.map((item) => (
                <li key={item} className="flex gap-2">
                  <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[var(--m-accent)]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      {MARKETING_FEATURES.map((feature, i) => (
        <article
          key={feature.id}
          id={feature.id === "job-detail" ? "features" : undefined}
          className={`m-feature-row${i % 2 === 1 ? " m-feature-row-reverse" : ""}`}
        >
          <div className="m-feature-copy">
            <h3 className="m-feature-title">{feature.title}</h3>
            <p className="m-feature-body">{feature.body}</p>
          </div>
          <div className="m-feature-shot overflow-hidden rounded-lg border border-[var(--m-line)] bg-[var(--surface)] shadow-sm">
            <Image
              src={feature.image}
              alt={feature.alt}
              width={1024}
              height={640}
              className="h-auto w-full"
              sizes="(max-width: 768px) 100vw, 50vw"
            />
          </div>
        </article>
      ))}
    </div>
  );
}