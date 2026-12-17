import { cn } from "@/lib/utils";

/** Sidebar / workspace nav row — flat 2026 active state. */
export function navPillClass(active: boolean, nested = false) {
  return cn(
    "app-nav-item flex items-center gap-2.5 rounded-md border border-transparent font-medium",
    nested ? "px-2.5 py-1.5 text-[13px]" : "px-2.5 py-1.5 text-[13.5px]",
    active
      ? "app-nav-active bg-[var(--nav-active)] text-[var(--ink)]"
      : "text-[#344054] hover:bg-[var(--hover)] hover:text-[var(--ink)]"
  );
}