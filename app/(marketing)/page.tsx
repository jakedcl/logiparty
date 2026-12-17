import { MarketingHome } from "@/components/marketing/marketing-home";
import { marketingMetadata } from "@/lib/marketing/metadata";

export const metadata = marketingMetadata({
  title:
    "Logiparty — Warehouse ops for event-logistics, scenic, and production trucking",
  path: "/",
});

/** Apex marketing homepage (tenant `/` redirects in proxy.ts). */
export const revalidate = 3600;

export default function HomePage() {
  return <MarketingHome />;
}
