"use client";

import { ChevronRight } from "lucide-react";
import { usePathname } from "next/navigation";
import { useBreadcrumbTitle } from "@/components/layout/breadcrumb-title";

const SEGMENTS: Record<string, string> = {
  dashboard: "Dashboard",
  dispatch: "Dispatch",
  jobs: "Jobs",
  "my-jobs": "My Jobs",
  inventory: "Inventory",
  quotes: "Quotes",
  invoices: "Invoices",
  storage: "Storage billing",
  clients: "Clients",
  team: "Team",
  reports: "Reports",
  notifications: "Notifications",
  settings: "Settings",
  help: "Help",
  profile: "Profile",
  "time-off": "Time off",
  activity: "Activity",
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const DETAIL_LABELS: Record<string, string> = {
  jobs: "Job",
  "my-jobs": "My job",
  quotes: "Quote",
  invoices: "Invoice",
};

export function pageLabel(pathname: string): string {
  if (pathname === "/dashboard" || pathname === "/dashboard/") {
    return "Dashboard";
  }
  const parts = pathname.split("/").filter(Boolean);
  const last = parts[parts.length - 1] ?? "dashboard";
  if (last in SEGMENTS) return SEGMENTS[last]!;
  if (UUID_RE.test(last)) {
    const parent = parts[parts.length - 2] ?? "";
    return DETAIL_LABELS[parent] ?? "Details";
  }
  if (parts[1] === "jobs" && parts.length >= 3) return "Job";
  if (parts[1] === "my-jobs" && parts.length >= 3) return "My job";
  return last.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

type Props = {
  orgName: string;
};

export function WorkspaceBreadcrumb({ orgName }: Props) {
  const pathname = usePathname() ?? "/dashboard";
  const override = useBreadcrumbTitle();
  const page = override?.trim() || pageLabel(pathname);

  return (
    <nav
      aria-label="Breadcrumb"
      className="hidden min-w-0 items-center gap-1.5 text-[13px] text-[var(--ink-3)] lg:flex"
    >
      <span className="truncate font-medium">{orgName}</span>
      <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-70" strokeWidth={1.6} aria-hidden />
      <span className="truncate font-medium text-[var(--ink)]">{page}</span>
    </nav>
  );
}