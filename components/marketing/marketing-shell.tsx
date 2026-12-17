import type { ReactNode } from "react";
import { MarketingFooter } from "@/components/marketing/marketing-footer";
import { MarketingHeader } from "@/components/marketing/marketing-header";
import { MarketingNavLinks } from "@/components/marketing/marketing-nav";
import { MarketingRoot } from "@/components/marketing/marketing-root";

/** Shared apex marketing chrome (header + footer) for legal / secondary pages. */
export function MarketingShell({
  children,
  active,
}: {
  children: ReactNode;
  active?: "privacy" | "terms";
}) {
  return (
    <MarketingRoot>
      <MarketingHeader>
        <MarketingNavLinks />
      </MarketingHeader>

      <main className="m-page-main">
        <div className="m-site-wrap m-legal-page">{children}</div>
      </main>

      <MarketingFooter active={active} maxWidth="max-w-3xl" />
    </MarketingRoot>
  );
}