import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { getOrgSlugFromHeaders } from "@/lib/org/subdomain";
import { isPublicDemoOrgSlug } from "@/lib/northline-sandbox/public-demo";
import {
  isNorthlineSandboxFeaturesEnabled,
  northlineSandboxMode,
} from "@/lib/northline-sandbox/sandbox-mode";

export function assertNorthlineSandboxServerAction(): void {
  if (!isNorthlineSandboxFeaturesEnabled()) {
    throw new Error("Northline sandbox is not configured");
  }
}

export async function assertNorthlineSandboxRequest(): Promise<void> {
  assertNorthlineSandboxServerAction();
  const headersList = await headers();
  const slug =
    getOrgSlugFromHeaders(headersList) ??
    (await auth())?.user?.orgSlug ??
    null;
  const mode = northlineSandboxMode();
  if (mode === "private" && slug !== "northline") {
    throw new Error("Northline sandbox actions require the northline tenant");
  }
  if (mode === "public" && (!slug || !isPublicDemoOrgSlug(slug))) {
    throw new Error("Public Northline demo actions require a demo tenant session");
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