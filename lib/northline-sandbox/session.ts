import { redirect } from "next/navigation";
import type { Session } from "next-auth";
import {
  findPublicDemoInstance,
  northlinePublicDemoOrgIsHealthy,
} from "@/lib/northline-sandbox/demo-health";
import { touchPublicDemoInstance } from "@/lib/northline-sandbox/provision";
import {
  isPublicDemoOrgSlug,
  publicDemoInstanceIdFromSession,
} from "@/lib/northline-sandbox/public-demo";
import {
  isNorthlineSandboxFeaturesEnabled,
  northlineSandboxMode,
} from "@/lib/northline-sandbox/sandbox-mode";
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
    const row = await findPublicDemoInstance(instanceId);
    if (!row) {
      redirect("/demo/launch");
    }
    const healthy = await northlinePublicDemoOrgIsHealthy(row.orgId);
    if (!healthy) {
      redirect("/demo/launch");
    }
    await touchPublicDemoInstance(instanceId);
  } else if (
    northlineSandboxMode() === "public" &&
    session.user.orgSlug &&
    isPublicDemoOrgSlug(session.user.orgSlug)
  ) {
    redirect("/demo/launch");
  }
  const workspace = await getSandboxWorkspace();
  if (!workspace) return;
  const onSession = sandboxResetGenerationFromSession(session);
  if (onSession == null) return;
  if (onSession < workspace.resetGeneration) {
    redirect("/login?sandbox=stale");
  }
}