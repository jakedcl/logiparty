import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Wordmark } from "@/components/ui/wordmark";
import { MarketingHeaderActions } from "@/components/marketing/marketing-header-actions";
import { MarketingMobileNav } from "@/components/marketing/marketing-mobile-nav";

/**
 * Apex marketing header — 68px flat bar + wordmark, nav, CTAs.
 */
export function MarketingHeader({
  brandHref = "/",
  brandAnchor = false,
  className,
  showSiteChrome = true,
  children,
}: {
  brandHref?: string;
  brandAnchor?: boolean;
  className?: string;
  /** Marketing CTAs + mobile menu (off for in-app demo chrome). */
  showSiteChrome?: boolean;
  /** Center nav links (desktop). */
  children?: ReactNode;
}) {
  return (
    <header className={cn("m-header", className)}>
      <div
        className={cn(
          "m-site-wrap m-header-inner",
          !showSiteChrome && "m-header-inner-compact"
        )}
      >
        <Wordmark href={brandHref} anchor={brandAnchor} />
        {children ? (
          <nav
            className={cn(
              "m-header-nav",
              !showSiteChrome && "m-header-nav-end m-header-nav-visible"
            )}
            aria-label="Main"
          >
            {children}
          </nav>
        ) : null}
        {showSiteChrome ? <MarketingHeaderActions /> : null}
        {showSiteChrome ? <MarketingMobileNav /> : null}
      </div>
    </header>
  );
}