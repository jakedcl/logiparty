import { redirect } from "next/navigation";
import type { Session } from "next-auth";
import { touchPublicDemoInstance } from "@/lib/northline-sandbox/provision";
import { publicDemoInstanceIdFromSession } from "@/lib/northline-sandbox/public-demo";
import { isNorthlineSandboxFeaturesEnabled } from "@/lib/northline-sandbox/sandbox-mode";
import { getSandboxWorkspace } from "@/lib/northline-sandbox/workspace";

export function sandboxResetGenerationFromSession(
  session: Session
): number | undefined {
  return session.user.northlineSandboxResetGeneration;
}

/** Redirect stale persona sessions after a workspace reset. */
export async function ensureSandboxSessionFresh(session: Session): Promise<void> {
  if (!isNorthlineSandboxFeaturesEnabled()) return;
  const instanceId = publicDemoInstanceIdFromSession(session);
  if (instanceId) {
    await touchPublicDemoInstance(instanceId);
  }
  const workspace = await getSandboxWorkspace();
  if (!workspace) return;
  const onSession = sandboxResetGenerationFromSession(session);
  if (onSession == null) return;
  if (onSession < workspace.resetGeneration) {
    redirect("/login?sandbox=stale");
  }
}