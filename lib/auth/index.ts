import { cache } from "react";
import NextAuth, { type Session } from "next-auth";
import { authConfig } from "./config";
import { applyLiveMembership, loadLiveMembership } from "./live-session";

const nextAuth = NextAuth(authConfig);

export const { handlers, signIn, signOut, unstable_update } = nextAuth;

/** One lookup per page render, however many components ask. */
const membershipForRequest = cache(loadLiveMembership);

/**
 * The signed-in user, checked against their current membership. Returns null for
 * someone who was removed, even while their cookie is still valid. Throws when
 * the database can't be reached, so an outage doesn't sign people out.
 */
export async function auth(): Promise<Session | null> {
  const session = await nextAuth.auth();
  if (!session?.user) return null;
  return applyLiveMembership(
    session,
    await membershipForRequest(session.user.orgId, session.user.id)
  );
}
