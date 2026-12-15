import type { Session } from "next-auth";
import { randomBytes } from "node:crypto";
import { NORTHLINE, type SeedOrg } from "@/lib/db/seed";
import { getNorthlinePublicDemoHost } from "@/lib/org/subdomain";
import {
  canonicalFixtureEmail,
  instanceScopedEmail,
  parseInstanceIdFromEmail,
} from "@/lib/northline-sandbox/instance-emails";

export { instanceScopedEmail } from "@/lib/northline-sandbox/instance-emails";
import {
  NORTHLINE_SANDBOX_PERSONAS,
  type NorthlineSandboxPersona,
} from "@/lib/northline-sandbox/personas";

export const NORTHLINE_PUBLIC_DEMO_COOKIE = "nlp_demo_instance";

export const PUBLIC_DEMO_ORG_SLUG_PREFIX = "nlp-";

const INSTANCE_ID_BYTES = 8;

export function isNorthlinePublicDemoDeployed(): boolean {
  return Boolean(getNorthlinePublicDemoHost());
}

export function northlinePublicDemoOrigin(): string | null {
  const host = getNorthlinePublicDemoHost();
  return host ? `https://${host}` : null;
}

export function newPublicDemoInstanceId(): string {
  return randomBytes(INSTANCE_ID_BYTES).toString("hex");
}

export function publicDemoOrgSlug(instanceId: string): string {
  return `${PUBLIC_DEMO_ORG_SLUG_PREFIX}${instanceId}`;
}

export function isPublicDemoOrgSlug(orgSlug: string): boolean {
  return orgSlug.startsWith(PUBLIC_DEMO_ORG_SLUG_PREFIX);
}

export function instanceIdFromOrgSlug(orgSlug: string): string | null {
  if (!isPublicDemoOrgSlug(orgSlug)) return null;
  const id = orgSlug.slice(PUBLIC_DEMO_ORG_SLUG_PREFIX.length);
  return id.length >= 8 ? id : null;
}

export function buildPublicDemoSeedOrg(instanceId: string): SeedOrg {
  const e = (email: string) => instanceScopedEmail(email, instanceId);
  return {
    ...NORTHLINE,
    slug: publicDemoOrgSlug(instanceId),
    people: NORTHLINE.people.map((p) => ({ ...p, email: e(p.email) })),
    orgAdminEmails: NORTHLINE.orgAdminEmails.map(e),
    managerEmails: NORTHLINE.managerEmails.map(e),
    staffEmails: NORTHLINE.staffEmails.map(e),
    warehouseEmails: NORTHLINE.warehouseEmails.map(e),
    driverEmails: NORTHLINE.driverEmails.map(e),
    clientEmails: NORTHLINE.clientEmails.map(e),
    clientTitles: Object.fromEntries(
      Object.entries(NORTHLINE.clientTitles ?? {}).map(([key, title]) => [
        e(key),
        title,
      ])
    ),
  };
}

export function sandboxPersonasForInstance(
  instanceId: string
): readonly NorthlineSandboxPersona[] {
  const e = (email: string) => instanceScopedEmail(email, instanceId);
  return NORTHLINE_SANDBOX_PERSONAS.map((p) => ({
    ...p,
    email: e(p.email),
  }));
}

export function isAllowlistedSandboxPersonaEmailForSession(
  email: string
): boolean {
  const canonical = canonicalFixtureEmail(email);
  return canonical != null;
}

export function publicDemoInstanceIdFromSession(
  session: Session | null
): string | null {
  if (!session?.user) return null;
  const fromJwt = session.user.northlinePublicDemoInstanceId;
  if (fromJwt) return fromJwt;
  const fromSlug = instanceIdFromOrgSlug(session.user.orgSlug);
  if (fromSlug) return fromSlug;
  return parseInstanceIdFromEmail(session.user.email);
}

export function sandboxWorkspaceIdForOrgSlug(orgSlug: string): string | null {
  if (orgSlug === "northline") return "default";
  return instanceIdFromOrgSlug(orgSlug);
}

export function sandboxWorkspaceIdForSession(
  session: Session | null,
  mode: "private" | "public"
): string {
  if (mode === "private") return "default";
  const instanceId = publicDemoInstanceIdFromSession(session);
  if (!instanceId) throw new Error("Missing public demo instance on session");
  return instanceId;
}

/** Require explicit opt-in before provisioning or cleanup against a hosted database. */
export function assertNorthlineSandboxDatabase(): void {
  if (process.env.NORTHLINE_SANDBOX_DATABASE !== "1") {
    throw new Error(
      "Northline sandbox mutations require NORTHLINE_SANDBOX_DATABASE=1 on this deployment"
    );
  }
}