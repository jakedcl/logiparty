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

/** Dashboard sidebar items for an internal (staff) session. */
export function buildDashboardNavItems(
  user: SessionMembership,
  staffTags: readonly string[] = []
): DashboardNavItem[] {
  const showTeam = canInviteUsers(user);
  const showClientInventory = canManageClientInventory(user, staffTags);
  const showEquipment = canManageOrgInventory(user, staffTags);
  const showFleet = canViewFleet(user);
  const showInventory = showClientInventory || showEquipment || showFleet;
  const showManager = canViewManagerDashboard(user);
  const showJobs = canManageJobs(user);
  const showMyJobs = canViewMyJobs(user);
  const showNotifications = showJobs || showMyJobs;

  const navItems: DashboardNavItem[] = [];
  if (showManager) {
    navItems.push({ href: "/dashboard", label: "Dashboard" });
  }
  if (showJobs) {
    navItems.push({ href: "/dashboard/quotes", label: "Quotes" });
    navItems.push({ href: "/dashboard/invoices", label: "Invoices" });
    navItems.push({
      href: "/dashboard/invoices/storage",
      label: "Storage billing",
    });
    navItems.push({ href: "/dashboard/jobs", label: "Jobs" });
    navItems.push({ href: "/dashboard/dispatch", label: "Dispatch" });
  }
  if (showMyJobs) {
    navItems.push({ href: "/dashboard/my-jobs", label: "My Jobs" });
  }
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
  navItems.push({ href: "/dashboard/settings", label: "Settings" });
  navItems.push({ href: "/dashboard/help", label: "Help" });

  return navItems;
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
    case "portal-jobs":
    case "portal-inventory":
      return "/dashboard";
    default:
      return "/dashboard";
  }
}