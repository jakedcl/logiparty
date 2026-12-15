import { headers } from "next/headers";
import { getOrgSlugFromHeaders } from "@/lib/org/subdomain";
import { isNorthlineSandboxDeployed } from "@/lib/northline-sandbox/enabled";

export function assertNorthlineSandboxServerAction(): void {
  if (!isNorthlineSandboxDeployed()) {
    throw new Error("Northline sandbox is not configured");
  }
}

export async function assertNorthlineSandboxRequest(): Promise<void> {
  assertNorthlineSandboxServerAction();
  const slug = getOrgSlugFromHeaders(await headers());
  if (slug !== "northline") {
    throw new Error("Northline sandbox actions require the northline tenant");
  }
}

export function sandboxPersonaPassword(): string {
  const value =
    process.env.NORTHLINE_SANDBOX_PERSONA_PASSWORD?.trim() ||
    process.env.SEED_PASSWORD?.trim();
  if (!value) {
    throw new Error("Sandbox persona password is not configured");
  }
  return value;
}