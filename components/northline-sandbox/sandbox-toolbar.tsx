import { NorthlineSandboxToolbarClient } from "@/components/northline-sandbox/sandbox-toolbar-client";
import { auth } from "@/lib/auth";
import {
  publicDemoInstanceIdFromSession,
  sandboxPersonasForInstance,
} from "@/lib/northline-sandbox/public-demo";
import { NORTHLINE_SANDBOX_PERSONAS } from "@/lib/northline-sandbox/personas";
import { isNorthlineSandboxFeaturesEnabled } from "@/lib/northline-sandbox/sandbox-mode";
import { getSandboxWorkspace } from "@/lib/northline-sandbox/workspace";

type Props = {
  positionClassName?: string;
};

export async function NorthlineSandboxToolbar({
  positionClassName,
}: Props = {}) {
  if (!isNorthlineSandboxFeaturesEnabled()) return null;
  const workspace = await getSandboxWorkspace();
  if (!workspace) return null;
  const session = await auth();
  const instanceId = publicDemoInstanceIdFromSession(session);
  const personas = instanceId
    ? sandboxPersonasForInstance(instanceId)
    : NORTHLINE_SANDBOX_PERSONAS;

  return (
    <NorthlineSandboxToolbarClient
      nyDateKey={workspace.nyDateKey}
      personas={personas}
      positionClassName={positionClassName}
    />
  );
}