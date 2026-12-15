import { NorthlinePublicDemoHintsClient } from "@/components/northline-sandbox/public-demo-hints-client";
import { northlineSandboxMode } from "@/lib/northline-sandbox/sandbox-mode";

/** First-visit tips for the hosted per-visitor Northline demo only. */
export function NorthlinePublicDemoHints() {
  if (northlineSandboxMode() !== "public") return null;
  return <NorthlinePublicDemoHintsClient />;
}