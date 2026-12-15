import { NorthlineSandboxToolbarClient } from "@/components/northline-sandbox/sandbox-toolbar-client";
import { isNorthlineSandboxDeployed } from "@/lib/northline-sandbox/enabled";
import { NORTHLINE_SANDBOX_PERSONAS } from "@/lib/northline-sandbox/personas";
import { getSandboxWorkspace } from "@/lib/northline-sandbox/workspace";

type Props = {
  positionClassName?: string;
};

export async function NorthlineSandboxToolbar({
  positionClassName,
}: Props = {}) {
  if (!isNorthlineSandboxDeployed()) return null;
  const workspace = await getSandboxWorkspace();
  if (!workspace) return null;

  return (
    <NorthlineSandboxToolbarClient
      nyDateKey={workspace.nyDateKey}
      personas={NORTHLINE_SANDBOX_PERSONAS}
      positionClassName={positionClassName}
    />
  );
}