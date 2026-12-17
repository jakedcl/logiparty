import { NorthlinePublicDemoHintsClient } from "@/components/northline-sandbox/public-demo-hints-client";
import { auth } from "@/lib/auth";
import { northlineSandboxMode } from "@/lib/northline-sandbox/sandbox-mode";

function tourCopyForSession(user: {
  isClient?: boolean;
  isManager?: boolean;
  isStaff?: boolean;
}): { headline: string; tips: readonly string[] } {
  if (user.isClient) {
    return {
      headline:
        "Client portal — requests, jobs in progress, and inventory in storage.",
      tips: [
        "Open a job to see schedules, crew assignments, and upload COIs or site documents.",
        "Inventory shows what the warehouse is holding for your company, with rack locations.",
        "Use Switch role in the bottom bar to preview manager dispatch or warehouse load-out.",
      ],
    };
  }

  if (user.isStaff && !user.isManager) {
    return {
      headline:
        "Warehouse view — assigned jobs, pull lists, and mark units loaded.",
      tips: [
        "My jobs lists today's load-ins and load-outs with pull lists ready to print.",
        "On a job, update quantity loaded as gear goes on the truck — locks prevent double-booking.",
        "Switch role to see the manager Dispatch board or a Harbor/Summit client portal.",
      ],
    };
  }

  return {
    headline:
      "Run Northline: Dispatch today, client inventory on the racks, storage billing.",
    tips: [
      "Dispatch shows today's load-ins/outs with trucks, venues, and crew counts.",
      "Inventory → Client — rack locations, receiving history, and pending client requests.",
      "Invoices → Storage — monthly storage and per-receipt handling for stored client gear.",
      "Bottom bar: switch persona or scrub Simulated day to walk job statuses.",
    ],
  };
}

/** Compact tour banner for the hosted per-visitor Northline demo only. */
export async function NorthlinePublicDemoHints() {
  if (northlineSandboxMode() !== "public") return null;
  const session = await auth();
  const { headline, tips } = tourCopyForSession(session?.user ?? {});
  return (
    <NorthlinePublicDemoHintsClient headline={headline} tips={tips} />
  );
}