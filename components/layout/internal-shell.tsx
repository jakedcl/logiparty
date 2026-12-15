import { headers } from "next/headers";
import { signOut } from "@/lib/auth";
import { absoluteRedirectUrl } from "@/lib/auth/redirect";
import type { Session } from "next-auth";
import { DevRoleSwitchPanel } from "@/components/dev/dev-role-switch-panel";
import { NorthlinePublicDemoHints } from "@/components/northline-sandbox/public-demo-hints";
import { NorthlineSandboxToolbar } from "@/components/northline-sandbox/sandbox-toolbar";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { SessionIdentity } from "@/components/layout/session-identity";
import { GlobalSearch } from "@/components/search/global-search";
import { buildDashboardNavItems } from "@/lib/navigation/dashboard-nav";
import { FALLBACK_PRIMARY_COLOR } from "@/lib/theme/primary-color";

type Props = {
  session: Session;
  primaryColor?: string;
  logoUrl?: string | null;
  staffTags?: string[];
  children: React.ReactNode;
};

async function signOutAction() {
  "use server";
  const headersList = await headers();
  await signOut({
    redirectTo: absoluteRedirectUrl(headersList, "/login"),
  });
}

export function InternalShell({
  session,
  primaryColor = FALLBACK_PRIMARY_COLOR,
  logoUrl,
  staffTags = [],
  children,
}: Props) {
  const orgName = session.user.orgName ?? "Organization";
  const navItems = buildDashboardNavItems(session.user, staffTags);

  return (
    <>
      <DashboardShell
        orgName={orgName}
        logoUrl={logoUrl}
        primaryColor={primaryColor}
        navItems={navItems}
        headerExtra={<GlobalSearch />}
        accountMenu={
          <SessionIdentity
            name={session.user.name}
            email={session.user.email}
            isOrgAdmin={session.user.isOrgAdmin}
            isManager={session.user.isManager}
            isStaff={session.user.isStaff}
            isClient={session.user.isClient}
            staffTags={staffTags}
            profileHref="/dashboard/settings/profile"
            signOutAction={signOutAction}
          />
        }
      >
        <div className="pb-20">
          <NorthlinePublicDemoHints />
          {children}
        </div>
      </DashboardShell>
      <NorthlineSandboxToolbar />
      <DevRoleSwitchPanel />
    </>
  );
}
