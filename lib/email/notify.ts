import { and, eq, ne, or } from "drizzle-orm";
import { after } from "next/server";
import { db } from "@/lib/db";
import { clientUsers, orgMemberships, users } from "@/lib/db/schema";
import { sendOrgEmail } from "@/lib/email/send-org-email";
import { isPublicDemoOrgSlug } from "@/lib/northline-sandbox/public-demo";
import { isNorthlineSandboxFeaturesEnabled } from "@/lib/northline-sandbox/sandbox-mode";
import { getNorthlineSandboxOrigin } from "@/lib/org/subdomain";

/**
 * Send mail once the user's response is out, so a slow or failing email never
 * holds up or breaks their action. Call it before `redirect()`, which throws.
 */
export function emailAfterResponse(send: () => Promise<unknown>): void {
  after(async () => {
    try {
      await send();
    } catch (err) {
      console.error("[email]", err);
    }
  });
}

/** Demo and sandbox copies hold made-up people, so nothing is sent for them. */
function isDemoOrg(orgSlug: string): boolean {
  return isNorthlineSandboxFeaturesEnabled() || isPublicDemoOrgSlug(orgSlug);
}

/** One address per person, however many roles or contact rows they have. */
function notifiedEmails(
  rows: { email: string; notifyEmail: boolean }[]
): string[] {
  const byAddress = new Map<string, string>();
  for (const row of rows) {
    if (row.notifyEmail === false || !row.email) continue;
    byAddress.set(row.email.toLowerCase(), row.email);
  }
  return [...byAddress.values()];
}

export function tenantAbsoluteUrl(orgSlug: string, path: string): string {
  const root =
    process.env.NEXT_PUBLIC_ROOT_DOMAIN?.trim().replace(/^www\./, "") ??
    "logiparty.com";
  const sandboxOrigin = getNorthlineSandboxOrigin();
  if (sandboxOrigin && orgSlug === "northline") {
    return `${sandboxOrigin}${path.startsWith("/") ? path : `/${path}`}`;
  }
  const isDev = process.env.NODE_ENV === "development";
  const base = isDev
    ? `http://${orgSlug}.localhost:3000`
    : `https://${orgSlug}.${root}`;
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

export async function listManagerEmails(
  orgId: string,
  exceptUserId?: string
): Promise<string[]> {
  if (!db) return [];
  const rows = await db
    .select({ email: users.email, notifyEmail: orgMemberships.notifyEmail })
    .from(orgMemberships)
    .innerJoin(users, eq(orgMemberships.userId, users.id))
    .where(
      and(
        eq(orgMemberships.orgId, orgId),
        or(
          eq(orgMemberships.isManager, true),
          eq(orgMemberships.isOrgAdmin, true)
        ),
        exceptUserId ? ne(orgMemberships.userId, exceptUserId) : undefined
      )
    );
  return notifiedEmails(rows);
}

export async function getUserEmailIfNotified(
  orgId: string,
  userId: string
): Promise<string | null> {
  if (!db) return null;
  const [row] = await db
    .select({ email: users.email, notifyEmail: orgMemberships.notifyEmail })
    .from(orgMemberships)
    .innerJoin(users, eq(orgMemberships.userId, users.id))
    .where(
      and(eq(orgMemberships.orgId, orgId), eq(orgMemberships.userId, userId))
    )
    .limit(1);
  if (!row || row.notifyEmail === false) return null;
  return row.email;
}

export async function listClientUserEmails(
  orgId: string,
  clientCompanyId: string,
  exceptUserId?: string
): Promise<string[]> {
  if (!db) return [];
  const rows = await db
    .select({ email: users.email, notifyEmail: orgMemberships.notifyEmail })
    .from(clientUsers)
    .innerJoin(users, eq(clientUsers.userId, users.id))
    .innerJoin(
      orgMemberships,
      and(
        eq(orgMemberships.userId, users.id),
        eq(orgMemberships.orgId, orgId)
      )
    )
    .where(
      and(
        eq(clientUsers.orgId, orgId),
        eq(clientUsers.clientCompanyId, clientCompanyId),
        exceptUserId ? ne(clientUsers.userId, exceptUserId) : undefined
      )
    );
  return notifiedEmails(rows);
}

export async function notifyClientCompanyUsers(params: {
  orgId: string;
  orgName: string;
  orgSlug: string;
  clientCompanyId: string;
  subject: string;
  headline: string;
  body: string;
  path: string;
  /** The person who did it; they don't need telling. */
  exceptUserId?: string;
}) {
  if (isDemoOrg(params.orgSlug)) return;
  const emails = await listClientUserEmails(
    params.orgId,
    params.clientCompanyId,
    params.exceptUserId
  );
  if (emails.length === 0) return;
  await sendOrgEmail({
    to: emails,
    orgName: params.orgName,
    subject: params.subject,
    headline: params.headline,
    body: params.body,
    actionLabel: "View in portal",
    actionUrl: tenantAbsoluteUrl(params.orgSlug, params.path),
  });
}

export async function notifyManagers(params: {
  orgId: string;
  orgName: string;
  orgSlug: string;
  subject: string;
  headline: string;
  body: string;
  path: string;
  /** The person who did it; they don't need telling. */
  exceptUserId?: string;
}) {
  if (isDemoOrg(params.orgSlug)) return;
  const emails = await listManagerEmails(params.orgId, params.exceptUserId);
  if (emails.length === 0) return;
  await sendOrgEmail({
    to: emails,
    orgName: params.orgName,
    subject: params.subject,
    headline: params.headline,
    body: params.body,
    actionLabel: "Open in dashboard",
    actionUrl: tenantAbsoluteUrl(params.orgSlug, params.path),
  });
}

export async function notifyUser(params: {
  orgId: string;
  orgName: string;
  orgSlug: string;
  userId: string;
  subject: string;
  headline: string;
  body: string;
  path: string;
}) {
  if (isDemoOrg(params.orgSlug)) return;
  const email = await getUserEmailIfNotified(params.orgId, params.userId);
  if (!email) return;
  await sendOrgEmail({
    to: email,
    orgName: params.orgName,
    subject: params.subject,
    headline: params.headline,
    body: params.body,
    actionLabel: "View",
    actionUrl: tenantAbsoluteUrl(params.orgSlug, params.path),
  });
}
