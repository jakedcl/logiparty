import { redirect } from "next/navigation";
import type { Session } from "next-auth";
import { isNorthlineSandboxDeployed } from "@/lib/northline-sandbox/enabled";
import { getSandboxWorkspace } from "@/lib/northline-sandbox/workspace";

export function sandboxResetGenerationFromSession(
  session: Session
): number | undefined {
  return session.user.northlineSandboxResetGeneration;
}

/** Redirect stale persona sessions after a workspace reset. */
export async function ensureSandboxSessionFresh(session: Session): Promise<void> {
  if (!isNorthlineSandboxDeployed()) return;
  const workspace = await getSandboxWorkspace();
  if (!workspace) return;
  const onSession = sandboxResetGenerationFromSession(session);
  if (onSession == null) return;
  if (onSession < workspace.resetGeneration) {
    redirect("/login?sandbox=stale");
  }
}