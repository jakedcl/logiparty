import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { LogipartyLogo } from "@/components/brand/logiparty-logo";
import { StartDemoButton } from "@/components/demo/start-demo-button";
import { MarketingRoot } from "@/components/marketing/marketing-root";
import { startDemo } from "@/lib/actions/start-demo";
import { getMarketingOrigin } from "@/lib/marketing/site";
import { isNorthlinePublicDemoDeployed } from "@/lib/northline-sandbox/public-demo";

export const metadata: Metadata = {
  title: "Live demo — Logiparty",
  description: "Try Logiparty with a sample event logistics company.",
  robots: { index: false, follow: false },
};

/**
 * Opening this page must stay free: bots load it all day. The demo copy is
 * only built when someone presses the button.
 */
export default async function DemoLaunchPage() {
  await headers(); // Render per request, not at build time.
  if (!isNorthlinePublicDemoDeployed()) redirect("/demo");

  return (
    <MarketingRoot>
      <div className="flex min-h-screen flex-col items-center justify-center px-4 py-10">
        <div className="lp-surface lp-enter w-full max-w-md p-6 sm:p-7">
          <div className="mb-6">
            <LogipartyLogo href={getMarketingOrigin()} markSize={32} />
          </div>
          <h1 className="lp-page-title mb-2">Try the live demo</h1>
          <p className="lp-page-sub mb-6">
            You get your own copy of Northline, a sample event logistics
            company. Change anything you like. No sign-up needed.
          </p>
          <form action={startDemo}>
            <StartDemoButton />
          </form>
          <p className="mt-4 text-sm text-[var(--muted)]">
            Your copy is cleared after about two hours without use.
          </p>
        </div>
      </div>
    </MarketingRoot>
  );
}
