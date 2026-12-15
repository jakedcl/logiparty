import { isNorthlineSandboxDeployed } from "@/lib/northline-sandbox/enabled";
import { isNorthlinePublicDemoDeployed } from "@/lib/northline-sandbox/public-demo";

export type NorthlineSandboxMode = "private" | "public" | null;

export function northlineSandboxMode(): NorthlineSandboxMode {
  if (isNorthlinePublicDemoDeployed()) return "public";
  if (isNorthlineSandboxDeployed()) return "private";
  return null;
}

export function isNorthlineSandboxFeaturesEnabled(): boolean {
  return northlineSandboxMode() != null;
}