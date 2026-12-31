import { headers } from "next/headers";
import { signOut } from "@/lib/auth";
import { absoluteRedirectUrl } from "@/lib/auth/redirect";
import type { Session } from "next-auth";
import { DevRoleSwitchPanel } from "@/components/dev/dev-role-switch-panel";
import { NorthlinePublicDemoHints } from "@/components/northline-sandbox/public-demo-hints";
import { NorthlineSandboxToolbar } from "@/components/northline-sandbox/sandbox-toolbar";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { SessionIdentity } from "@/components/layout/session-identity";
import { WorkspaceTopbarActions } from "@/components/layout/workspace-topbar-actions";
import { GlobalSearch } from "@/components/search/global-search";
import { listNotifications } from "@/lib/actions/notifications";
import { buildDashboardNavStructure } from "@/lib/navigation/dashboard-nav";
import { displayEmailForUi } from "@/lib/demo/display-email";
import { FALLBACK_PRIMARY_COLOR } from "@/lib/theme/primary-color";
import {
  isNorthlineSandboxFeaturesEnabled,
  northlineSandboxMode,
} from "@/lib/northline-sandbox/sandbox-mode";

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

export async function InternalShell({
  session,
  primaryColor = FALLBACK_PRIMARY_COLOR,
  logoUrl,
  staffTags = [],
  children,
}: Props) {
  const orgName = session.user.orgName ?? "Organization";
  const { groups, utilities } = buildDashboardNavStructure(
    session.user,
    staffTags
  );
  const notifications = await listNotifications(session.user.orgId).catch(
    () => null
  );
  const notificationCount = notifications?.length ?? null;
  const workspaceSubtitle =
    northlineSandboxMode() === "public" ? "Demo workspace" : undefined;
  const sandboxDemoBar = isNorthlineSandboxFeaturesEnabled();

  return (
    <>
      <DashboardShell
        sandboxDemoBar={sandboxDemoBar}
        orgName={orgName}
        logoUrl={logoUrl}
        primaryColor={primaryColor}
        navGroups={groups}
        navUtilities={utilities}
        workspaceSubtitle={workspaceSubtitle}
        notificationCount={notificationCount}
        headerExtra={<GlobalSearch />}
        headerActions={<WorkspaceTopbarActions user={session.user} />}
        accountMenu={
          <SessionIdentity
            name={session.user.name}
            email={session.user.email ? displayEmailForUi(session.user.email) : session.user.email}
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
        <NorthlinePublicDemoHints />
        {children}
      </DashboardShell>
      <NorthlineSandboxToolbar />
      <DevRoleSwitchPanel />
    </>
  );
}