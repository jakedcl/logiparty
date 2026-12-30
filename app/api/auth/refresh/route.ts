import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth, signOut, unstable_update } from "@/lib/auth";
import {
  absoluteRedirectUrl,
  postAuthPath,
  signedOutPath,
} from "@/lib/auth/redirect";

/**
 * Brings the session cookie in line with the database, then sends the user on.
 * `requireSession()` redirects here from pages, which can't write cookies.
 * Without this, proxy.ts (which only reads the cookie) would keep bouncing a
 * removed user from /login back into the app.
 */
export async function GET() {
  const session = await auth();
  const headersList = await headers();
  if (!session) {
    await signOut({ redirect: false });
    redirect(absoluteRedirectUrl(headersList, signedOutPath(headersList)));
  }
  if (session.rolesChanged) await unstable_update({});
  redirect(absoluteRedirectUrl(headersList, postAuthPath(session.user)));
}
