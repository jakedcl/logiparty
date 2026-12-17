import Link from "next/link";
import { MarketingDemoLink } from "@/components/marketing/marketing-demo-link";

export function MarketingNavLinks() {
  return (
    <>
      <Link href="/#about" className="m-header-nav-link">
        Who it&apos;s for
      </Link>
      <Link href="/#features" className="m-header-nav-link">
        Features
      </Link>
      <Link href="/#how" className="m-header-nav-link">
        How it works
      </Link>
      <MarketingDemoLink className="m-header-nav-link">Demo</MarketingDemoLink>
      <Link href="/pricing" className="m-header-nav-link">
        Pricing
      </Link>
    </>
  );
}