import { getNorthlineSandboxHost } from "@/lib/org/subdomain";

/** True when this deployment is configured as the Northline private sandbox. */
export function isNorthlineSandboxDeployed(): boolean {
  return Boolean(getNorthlineSandboxHost());
}