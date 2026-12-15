import type { Session } from "next-auth";
import { auth } from "@/lib/auth";
import {
  sandboxWorkspaceIdForOrgSlug,
  sandboxWorkspaceIdForSession,
} from "@/lib/northline-sandbox/public-demo";
import { northlineSandboxMode } from "@/lib/northline-sandbox/sandbox-mode";

export async function resolveSandboxWorkspaceId(
  session?: Session | null
): Promise<string | null> {
  const mode = northlineSandboxMode();
  if (!mode) return null;
  const active = session ?? (await auth());
  if (mode === "private") return "default";
  if (!active?.user?.orgSlug) return null;
  return (
    sandboxWorkspaceIdForSession(active, "public") ??
    sandboxWorkspaceIdForOrgSlug(active.user.orgSlug)
  );
}