import { Suspense } from "react";
import { NorthlinePublicDemoHintsClient } from "@/components/northline-sandbox/public-demo-hints-client";
import { auth } from "@/lib/auth";
import { getSessionStaffTags } from "@/lib/org/context";
import {
  publicDemoTourRole,
  publicDemoTourSteps,
} from "@/lib/demo/public-tour";
import { northlineSandboxMode } from "@/lib/northline-sandbox/sandbox-mode";

function tourCopyForSession(user: {
  isClient?: boolean;
  isManager?: boolean;
  isStaff?: boolean;
}): { headline: string } {
  if (user.isClient) {
    return {
      headline:
        "Client portal — requests, jobs in progress, and inventory in storage.",
    };
  }

  if (user.isStaff && !user.isManager) {
    return {
      headline:
        "Warehouse view — assigned jobs, pull lists, and mark units loaded.",
    };
  }

  return {
    headline:
      "Run Northline: Dispatch today, client inventory on the racks, storage billing.",
  };
}

/** Compact tour banner for the hosted per-visitor Northline demo only. */
export async function NorthlinePublicDemoHints() {
  if (northlineSandboxMode() !== "public") return null;
  const session = await auth();
  const user = session?.user;
  const { headline } = tourCopyForSession(user ?? {});
  const tags =
    session && user?.isStaff && !user.isManager
      ? await getSessionStaffTags(session).catch(() => [])
      : [];
  const steps = publicDemoTourSteps(publicDemoTourRole(user ?? {}), tags);
  return (
    <Suspense fallback={null}>
      <NorthlinePublicDemoHintsClient headline={headline} steps={steps} />
    </Suspense>
  );
}
