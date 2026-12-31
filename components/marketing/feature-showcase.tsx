import Image from "next/image";

const FEATURES = [
  {
    title: "Know where everything is.",
    body: "Every piece has a photo, a count and a rack location.",
    image: "/marketing/inventory-list.webp",
    alt: "Client inventory list with a photo, rack location and quantity for each item",
  },
  {
    title: "See what didn’t come back.",
    body: "Check gear in after strike as returned, missing or damaged.",
    image: "/marketing/returns.webp",
    alt: "Return check-in for a backdrop banner: 5 returned, 1 missing, 1 damaged and 1 still unaccounted, with a damage photo",
  },
  {
    title: "Stop answering “how many do we have?”",
    body: "Clients check their own inventory, jobs and invoices, under your logo.",
    image: "/marketing/client-portal.webp",
    alt: "Client portal with the warehouse’s own logo, showing a client their stored items",
  },
] as const;

export function FeatureShowcase() {
  return (
    <div className="m-feature-list">
      {FEATURES.map((feature, i) => (
        <article
          key={feature.image}
          className={`m-feature-row${i % 2 === 1 ? " m-feature-row-reverse" : ""}`}
        >
          <div className="m-feature-copy">
            <h2 className="m-section-title">{feature.title}</h2>
            <p className="m-feature-body">{feature.body}</p>
          </div>
          <div className="m-feature-shot">
            <Image
              src={feature.image}
              alt={feature.alt}
              width={1200}
              height={900}
              className="h-auto w-full"
              sizes="(max-width: 768px) 100vw, 640px"
            />
          </div>
        </article>
      ))}
    </div>
  );
}
