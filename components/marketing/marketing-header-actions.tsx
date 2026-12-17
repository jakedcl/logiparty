import Link from "next/link";
import { Button } from "@/components/ui/button";
import { MarketingDemoLink } from "@/components/marketing/marketing-demo-link";

/** Desktop header CTAs — Log in, demo, pilot. */
export function MarketingHeaderActions({
  className = "m-header-actions hidden lg:flex",
}: {
  className?: string;
}) {
  return (
    <div className={className}>
      <Link href="/login" className="m-header-login">
        Log in
      </Link>
      <Button asChild variant="outline" className="m-header-btn m-header-btn-secondary">
        <MarketingDemoLink>Try live demo</MarketingDemoLink>
      </Button>
      <Button asChild className="m-header-btn m-header-btn-primary">
        <Link href="/#request-access">Request a pilot</Link>
      </Button>
    </div>
  );
}