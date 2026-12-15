"use client";

import { usePathname } from "next/navigation";
import { SegmentedControl } from "@/components/marketing/segmented-control";
import { cn } from "@/lib/utils";

export const PORTAL_NAV = [
  { id: "home", href: "/portal", label: "Home" },
  { id: "quotes", href: "/portal/quotes", label: "Quotes" },
  { id: "jobs", href: "/portal/jobs", label: "Jobs" },
  { id: "inventory", href: "/portal/inventory", label: "Inventory" },
  { id: "invoices", href: "/portal/invoices", label: "Invoices" },
  { id: "notes", href: "/portal/notes", label: "Notes" },
] as const;

export type PortalNavId = (typeof PORTAL_NAV)[number]["id"];

function portalNavIdFromPath(pathname: string): PortalNavId {
  if (pathname.startsWith("/portal/quotes")) return "quotes";
  if (pathname.startsWith("/portal/invoices")) return "invoices";
  if (pathname.startsWith("/portal/jobs")) return "jobs";
  if (pathname.startsWith("/portal/inventory")) return "inventory";
  if (pathname.startsWith("/portal/notes")) return "notes";
  return "home";
}

/** Same capsule as the landing product demo (Jobs / Inventory / Portal / Staff). */
export function PortalNav({
  className,
  activeId,
  staticNav = false,
}: {
  className?: string;
  /** Override active segment (public demo without routing). */
  activeId?: PortalNavId;
  /** Render segments without links (public demo). */
  staticNav?: boolean;
}) {
  const pathname = usePathname();
  const value = activeId ?? portalNavIdFromPath(pathname);

  return (
    <SegmentedControl
      className={cn("m-seg-wrap-wide", className)}
      segments={PORTAL_NAV.map((item) => ({
        id: item.id,
        label: item.label,
        ...(staticNav ? {} : { href: item.href }),
      }))}
      value={value}
      ariaLabel="Portal"
    />
  );
}
