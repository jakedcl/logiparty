import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { Session } from "next-auth";
import { db } from "@/lib/db";
import { orgMemberships, users } from "@/lib/db/schema";

/**
 * The session cookie is a 7-day JWT, so what it says about a person can be out
 * of date. Every `auth()` call compares it with the current membership row
 * (see `lib/auth/index.ts`): no membership means no session, and role flags
 * always come from the database.
 */

/** Route handler that rewrites or clears the cookie. Pages can't do it themselves. */
export const SESSION_REFRESH_PATH = "/api/auth/refresh";

export type RoleFlags = {
  isOrgAdmin: boolean;
  isManager: boolean;
  isStaff: boolean;
  isClient: boolean;
};

export type LiveMembership = RoleFlags & { passwordHash: string | null };

/** Short fingerprint of the password hash, so a password change ends old sessions. */
export function passwordVersion(passwordHash: string | null): string {
  return createHash("sha256")
    .update(passwordHash ?? "")
    .digest("base64url")
    .slice(0, 22);
}

/** Plain `db` on purpose: this runs before there is a trusted org context. */
export async function loadLiveMembership(
  orgId: string,
  userId: string
): Promise<LiveMembership | null> {
  if (!db) return null;
  const [row] = await db
    .select({
      isOrgAdmin: orgMemberships.isOrgAdmin,
      isManager: orgMemberships.isManager,
      isStaff: orgMemberships.isStaff,
      isClient: orgMemberships.isClient,
      passwordHash: users.passwordHash,
    })
    .from(orgMemberships)
    .innerJoin(users, eq(orgMemberships.userId, users.id))
    .where(
      and(eq(orgMemberships.orgId, orgId), eq(orgMemberships.userId, userId))
    )
    .limit(1);
  return row ?? null;
}

/**
 * Roles the holder of a cookie has right now, or null when the cookie must no
 * longer work: membership gone, no role left, or password changed since login.
 * Cookies issued before password versions existed have none and are accepted.
 */
export function currentRoles(
  cookiePasswordVersion: string | undefined,
  membership: LiveMembership | null
): RoleFlags | null {
  if (!membership) return null;
  const { isOrgAdmin, isManager, isStaff, isClient, passwordHash } = membership;
  if (!isOrgAdmin && !isManager && !isStaff && !isClient) return null;
  if (
    cookiePasswordVersion !== undefined &&
    cookiePasswordVersion !== passwordVersion(passwordHash)
  ) {
    return null;
  }
  return { isOrgAdmin, isManager, isStaff, isClient };
}

/** Cookie session + current membership → the session the app may trust. */
export function applyLiveMembership(
  session: Session,
  membership: LiveMembership | null
): Session | null {
  const { passwordVersion: cookiePasswordVersion, ...rest } = session;
  const roles = currentRoles(cookiePasswordVersion, membership);
  if (!roles) return null;
  const { user } = session;
  const rolesChanged =
    user.isOrgAdmin !== roles.isOrgAdmin ||
    user.isManager !== roles.isManager ||
    user.isStaff !== roles.isStaff ||
    user.isClient !== roles.isClient;
  return { ...rest, user: { ...user, ...roles }, rolesChanged };
}
