import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { invites, organizations, users } from "@/lib/db/schema";
import { acceptInvite } from "@/lib/actions/invites";
import { signIn } from "@/lib/auth";
import { absoluteRedirectUrl } from "@/lib/auth/redirect";
import { OrgTheme } from "@/components/layout/org-theme";
import { Button } from "@/components/ui/button";
import { resolvePrimaryColor } from "@/lib/theme/primary-color";
import { displayEmailForUi } from "@/lib/demo/display-email";

export default async function InviteAcceptPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  if (!db) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <p className="lp-surface max-w-sm p-6 text-sm text-[var(--muted)]">
          Database not configured.
        </p>
      </div>
    );
  }

  const [invite] = await db
    .select()
    .from(invites)
    .where(eq(invites.token, token))
    .limit(1);

  if (!invite || invite.acceptedAt || invite.expiresAt <= new Date()) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <p className="lp-surface lp-enter max-w-sm p-6 text-sm text-[var(--muted)]">
          This invitation is invalid or expired.
        </p>
      </div>
    );
  }

  const [org] = await db
    .select()
    .from(organizations)
    .where(eq(organizations.id, invite.orgId))
    .limit(1);

  const [existingUser] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, invite.email))
    .limit(1);

  return (
    <OrgTheme primaryColor={resolvePrimaryColor(org?.primaryColor)} className="lp-app">
    <div className="flex min-h-screen items-center justify-center bg-[var(--canvas)] p-4">
      <div className="lp-surface lp-enter w-full max-w-sm rounded-[10px] border border-[var(--line)] p-6 shadow-[var(--shadow-xs)]">
        <h1 className="lp-page-title mb-1">{org?.name ?? "Organization"}</h1>
        <p className="lp-page-sub mb-6">
          Complete your account for {displayEmailForUi(invite.email)}
        </p>
        <form
          action={async (formData) => {
            "use server";
            formData.set("token", token);
            const result = await acceptInvite(formData);
            const [orgRow] = await db!
              .select({ slug: organizations.slug })
              .from(organizations)
              .where(eq(organizations.id, result.orgId))
              .limit(1);
            const headersList = await headers();
            const orgSlug = orgRow?.slug ?? "nydac";
            if (result.usedExistingAccount) {
              redirect(
                absoluteRedirectUrl(
                  headersList,
                  `/login?joined=1&org=${encodeURIComponent(orgSlug)}`
                )
              );
            }
            const dest = invite.isClient ? "/portal" : "/dashboard";
            await signIn("credentials", {
              email: result.email,
              password: formData.get("password") as string,
              orgSlug,
              redirectTo: absoluteRedirectUrl(headersList, dest),
            });
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="firstName" className="app-label mb-1">
                First name
              </label>
              <input
                id="firstName"
                name="firstName"
                required
                className="lp-input"
              />
            </div>
            <div>
              <label htmlFor="lastName" className="app-label mb-1">
                Last name
              </label>
              <input
                id="lastName"
                name="lastName"
                required
                className="lp-input"
              />
            </div>
          </div>
          {invite.isClient && (
            <div>
              <label htmlFor="title" className="app-label mb-1">
                Job title
              </label>
              <input id="title" name="title" className="lp-input" />
            </div>
          )}
          {existingUser ? (
            <p className="text-sm text-[var(--muted)]">
              This email already has an account. Accepting adds you to this
              organization — sign in afterward with your existing password.
            </p>
          ) : (
            <div>
              <label htmlFor="password" className="app-label mb-1">
                Password
              </label>
              <input
                id="password"
                name="password"
                type="password"
                required
                minLength={8}
                className="lp-input"
              />
            </div>
          )}
          <Button type="submit" className="w-full py-2">
            {existingUser ? "Join organization" : "Create account"}
          </Button>
        </form>
      </div>
    </div>
    </OrgTheme>
  );
}
