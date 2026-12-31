import Link from "next/link";
import { Button } from "@/components/ui/button";

/** Desktop header links — Pricing, Log in, pilot. */
export function MarketingHeaderActions({
  className = "m-header-actions hidden lg:flex",
}: {
  className?: string;
}) {
  return (
    <div className={className}>
      <Link href="/pricing" className="m-header-login">
        Pricing
      </Link>
      <Link href="/login" className="m-header-login">
        Log in
      </Link>
      <Button asChild variant="outline" className="m-header-btn m-header-btn-secondary">
        <Link href="/#request-access">Request a pilot</Link>
      </Button>
    </div>
  );
}