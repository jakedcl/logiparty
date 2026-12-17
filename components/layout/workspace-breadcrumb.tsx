"use client";

import { ChevronRight } from "lucide-react";
import { usePathname } from "next/navigation";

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

function pageLabel(pathname: string): string {
  if (pathname === "/dashboard" || pathname === "/dashboard/") {
    return "Dashboard";
  }
  const parts = pathname.split("/").filter(Boolean);
  const last = parts[parts.length - 1] ?? "dashboard";
  if (last in SEGMENTS) return SEGMENTS[last]!;
  if (parts[1] === "jobs" && parts.length === 3) return "Job";
  if (parts[1] === "my-jobs" && parts.length === 3) return "My job";
  return last.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

type Props = {
  orgName: string;
};

export function WorkspaceBreadcrumb({ orgName }: Props) {
  const pathname = usePathname() ?? "/dashboard";
  const page = pageLabel(pathname);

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