import type { DashboardNavItem } from "@/components/layout/dashboard-shell";
import type { DemoScreenId } from "@/lib/demo/steps";
import type { SessionMembership } from "@/lib/auth/permissions";
import {
  canInviteUsers,
  canManageClientInventory,
  canManageJobs,
  canManageOrgInventory,
  canViewFleet,
  canViewManagerDashboard,
  canViewMyJobs,
} from "@/lib/auth/permissions";
import { inventoryHref } from "@/lib/inventory/hub";

export type DashboardNavGroup = {
  label: string;
  items: DashboardNavItem[];
};

export type DashboardNavStructure = {
  groups: DashboardNavGroup[];
  utilities: DashboardNavItem[];
};

/** Grouped sidebar + bottom utilities for the 2026 app shell. */
export function buildDashboardNavStructure(
  user: SessionMembership,
  staffTags: readonly string[] = []
): DashboardNavStructure {
  const showTeam = canInviteUsers(user);
  const showClientInventory = canManageClientInventory(user, staffTags);
  const showEquipment = canManageOrgInventory(user, staffTags);
  const showFleet = canViewFleet(user);
  const showInventory = showClientInventory || showEquipment || showFleet;
  const showManager = canViewManagerDashboard(user);
  const showJobs = canManageJobs(user);
  const showMyJobs = canViewMyJobs(user);
  const showNotifications = showJobs || showMyJobs;

  const operations: DashboardNavItem[] = [];
  if (showManager) {
    operations.push({
      href: "/dashboard",
      label: "Dashboard",
      iconKey: "dashboard",
    });
  }
  if (showJobs) {
    operations.push({
      href: "/dashboard/dispatch",
      label: "Dispatch",
      iconKey: "dispatch",
    });
    operations.push({
      href: "/dashboard/jobs",
      label: "Jobs",
      iconKey: "jobs",
    });
  }
  if (showMyJobs) {
    operations.push({
      href: "/dashboard/my-jobs",
      label: "My Jobs",
      iconKey: "my-jobs",
    });
  }

  const warehouse: DashboardNavItem[] = [];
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
    warehouse.push({
      href: "/dashboard/inventory",
      label: "Inventory",
      iconKey: "inventory",
      children: inventoryChildren,
    });
  }

  const billing: DashboardNavItem[] = [];
  if (showJobs) {
    billing.push({
      href: "/dashboard/quotes",
      label: "Quotes",
      iconKey: "quotes",
    });
    billing.push({
      href: "/dashboard/invoices",
      label: "Invoices",
      iconKey: "invoices",
    });
    billing.push({
      href: "/dashboard/invoices/storage",
      label: "Storage billing",
      iconKey: "storage-billing",
    });
  }

  const directory: DashboardNavItem[] = [];
  if (showTeam) {
    directory.push({
      href: "/dashboard/clients",
      label: "Clients",
      iconKey: "clients",
    });
    directory.push({
      href: "/dashboard/team",
      label: "Team",
      iconKey: "team",
    });
  }
  if (showManager) {
    directory.push({
      href: "/dashboard/reports",
      label: "Reports",
      iconKey: "reports",
    });
  }

  const utilities: DashboardNavItem[] = [];
  if (showNotifications) {
    utilities.push({
      href: "/dashboard/notifications",
      label: "Notifications",
      iconKey: "notifications",
    });
  }
  utilities.push({
    href: "/dashboard/settings",
    label: "Settings",
    iconKey: "settings",
  });
  utilities.push({
    href: "/dashboard/help",
    label: "Help",
    iconKey: "help",
  });

  const groups: DashboardNavGroup[] = [];
  if (operations.length) groups.push({ label: "Operations", items: operations });
  if (warehouse.length) groups.push({ label: "Warehouse", items: warehouse });
  if (billing.length) groups.push({ label: "Billing", items: billing });
  if (directory.length) groups.push({ label: "Directory", items: directory });

  return { groups, utilities };
}

/** Flat list — used by legacy callers and tests. Order: groups then utilities. */
export function buildDashboardNavItems(
  user: SessionMembership,
  staffTags: readonly string[] = []
): DashboardNavItem[] {
  const { groups, utilities } = buildDashboardNavStructure(user, staffTags);
  return [...groups.flatMap((g) => g.items), ...utilities];
}

/** Manager with full inventory access — matches the guided tour persona. */
export const DEMO_MANAGER_MEMBERSHIP: SessionMembership = {
  isOrgAdmin: false,
  isManager: true,
  isStaff: false,
  isClient: false,
};

/** Field staff — guided tour “My Jobs” step. */
export const DEMO_STAFF_MEMBERSHIP: SessionMembership = {
  isOrgAdmin: false,
  isManager: false,
  isStaff: true,
  isClient: false,
};

/** Synthetic pathname so DashboardShell highlights match the scripted screen. */
export function demoStaffPathForScreen(screen: DemoScreenId): string {
  switch (screen) {
    case "dashboard":
      return "/dashboard";
    case "jobs":
    case "job":
      return "/dashboard/jobs";
    case "inventory":
      return "/dashboard/inventory?tab=client";
    case "notifications":
      return "/dashboard/notifications";
    case "team":
      return "/dashboard/team";
    case "my-jobs":
      return "/dashboard/my-jobs";
    default:
      return "/dashboard";
  }
}