import { headers } from "next/headers";
import { signOut } from "@/lib/auth";
import { absoluteRedirectUrl } from "@/lib/auth/redirect";
import type { Session } from "next-auth";
import { DevRoleSwitchPanel } from "@/components/dev/dev-role-switch-panel";
import { NorthlineSandboxToolbar } from "@/components/northline-sandbox/sandbox-toolbar";
import {
  DashboardShell,
  type DashboardNavItem,
} from "@/components/layout/dashboard-shell";
import { SessionIdentity } from "@/components/layout/session-identity";
import {
  canManageClientInventory,
  canManageJobs,
  canManageOrgInventory,
  canInviteUsers,
  canViewFleet,
  canViewMyJobs,
  canViewManagerDashboard,
} from "@/lib/auth/permissions";
import { GlobalSearch } from "@/components/search/global-search";
import { inventoryHref } from "@/lib/inventory/hub";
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
  const showTeam = canInviteUsers(session.user);
  const showClientInventory = canManageClientInventory(
    session.user,
    staffTags
  );
  const showEquipment = canManageOrgInventory(session.user, staffTags);
  const showFleet = canViewFleet(session.user);
  const showInventory = showClientInventory || showEquipment || showFleet;
  const showManager = canViewManagerDashboard(session.user);
  const showJobs = canManageJobs(session.user);
  const showMyJobs = canViewMyJobs(session.user);
  const showNotifications = showJobs || showMyJobs;

  const navItems: DashboardNavItem[] = [];
  if (showManager) {
    navItems.push({ href: "/dashboard", label: "Dashboard" });
  }
  if (showJobs) {
    navItems.push({ href: "/dashboard/quotes", label: "Quotes" });
    navItems.push({ href: "/dashboard/invoices", label: "Invoices" });
    navItems.push({ href: "/dashboard/jobs", label: "Jobs" });
  }
  if (showMyJobs) navItems.push({ href: "/dashboard/my-jobs", label: "My Jobs" });
  if (showNotifications) {
    navItems.push({ href: "/dashboard/notifications", label: "Notifications" });
  }
  if (showInventory) {
    const inventoryChildren: NonNullable<DashboardNavItem["children"]> = [];
    if (showClientInventory) {
      inventoryChildren.push({
        href: inventoryHref({ tab: "client" }),
        label: "Client",
        tab: "client",
      });
    }
    if (showEquipment) {
      inventoryChildren.push({
        href: inventoryHref({ tab: "equipment" }),
        label: "Equipment",
        tab: "equipment",
      });
    }
    if (showFleet) {
      inventoryChildren.push({
        href: inventoryHref({ tab: "fleet" }),
        label: "Fleet",
        tab: "fleet",
      });
    }
    navItems.push({
      href: "/dashboard/inventory",
      label: "Inventory",
      children: inventoryChildren,
    });
  }
  if (showTeam) {
    navItems.push({ href: "/dashboard/team", label: "Team" });
    navItems.push({ href: "/dashboard/clients", label: "Clients" });
  }
  if (showManager) {
    navItems.push({ href: "/dashboard/reports", label: "Reports" });
  }
  // My Profile lives under Settings — always show the hub
  navItems.push({ href: "/dashboard/settings", label: "Settings" });
  navItems.push({ href: "/dashboard/help", label: "Help" });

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
        <div className="pb-20">{children}</div>
      </DashboardShell>
      <NorthlineSandboxToolbar />
      <DevRoleSwitchPanel />
    </>
  );
}
