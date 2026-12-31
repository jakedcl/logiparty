import Link from "next/link";
import { MarketingDemoLink } from "@/components/marketing/marketing-demo-link";

export function MarketingNavLinks() {
  return (
    <>
      <Link href="/#features" className="m-header-nav-link">
        Features
      </Link>
      <Link href="/pricing" className="m-header-nav-link">
        Pricing
      </Link>
      <MarketingDemoLink className="m-header-nav-link">Demo</MarketingDemoLink>
    </>
  );
}