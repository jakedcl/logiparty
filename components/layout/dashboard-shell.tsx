"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { Bell, ChevronDown, Menu, Search, X } from "lucide-react";
import { OrgTheme } from "@/components/layout/org-theme";
import { DashboardNavIcon } from "@/components/layout/dashboard-nav-icons";
import { WorkspaceBreadcrumb } from "@/components/layout/workspace-breadcrumb";
import { cn } from "@/lib/utils";
import { navPillClass } from "@/components/ui/nav-pill";
import { FALLBACK_PRIMARY_COLOR } from "@/lib/theme/primary-color";
import type { DashboardNavIconKey } from "@/lib/navigation/dashboard-nav-icons";
import type { DashboardNavGroup } from "@/lib/navigation/dashboard-nav";

export type DashboardNavChild = {
  href: string;
  label: string;
  tab?: string;
};

export type DashboardNavItem = {
  href: string;
  label: string;
  iconKey?: DashboardNavIconKey;
  children?: DashboardNavChild[];
};

type Props = {
  orgName: string;
  logoUrl?: string | null;
  primaryColor?: string;
  navGroups: DashboardNavGroup[];
  navUtilities: DashboardNavItem[];
  headerExtra?: React.ReactNode;
  headerActions?: React.ReactNode;
  accountMenu: React.ReactNode;
  workspaceSubtitle?: string;
  notificationCount?: number | null;
  children: React.ReactNode;
  navActivePath?: string;
  staticNav?: boolean;
  brandHighlightKey?: string;
  /** Extra bottom clearance for the floating Northline demo bar. */
  sandboxDemoBar?: boolean;
};

function pathOnly(href: string): string {
  return href.split("?")[0]?.split("#")[0] ?? href;
}

function navItemActive(pathname: string, href: string): boolean {
  const path = pathOnly(href);
  if (path === "/dashboard") return pathname === "/dashboard";
  return pathname === path || pathname.startsWith(`${path}/`);
}

function childActive(
  pathname: string,
  searchParams: URLSearchParams,
  child: DashboardNavChild,
  siblings: readonly DashboardNavChild[]
): boolean {
  if (!navItemActive(pathname, child.href)) return false;
  if (!child.tab) return true;
  const current = searchParams.get("tab");
  if (current === child.tab) return true;
  if (!current) {
    const first = siblings.find((s) => s.tab)?.tab;
    return first === child.tab;
  }
  return false;
}

function orgInitials(orgName: string): string {
  const words = orgName.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0]![0] ?? ""}${words[1]![0] ?? ""}`.toUpperCase();
  }
  return (orgName.trim().slice(0, 2) || "•").toUpperCase();
}

function TenantHeader({
  orgName,
  logoUrl,
  workspaceSubtitle,
  highlightKey,
  compact = false,
}: {
  orgName: string;
  logoUrl?: string | null;
  workspaceSubtitle?: string;
  highlightKey?: string;
  compact?: boolean;
}) {
  if (compact) {
    return (
      <div
        className="flex min-w-0 flex-1 items-center gap-2"
        {...(highlightKey ? { "data-demo-hl": highlightKey } : {})}
      >
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logoUrl}
            alt=""
            className="h-7 w-auto max-w-[80px] shrink-0"
          />
        ) : (
          <span className="lp-tenant-mark flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[11px] font-semibold">
            {orgInitials(orgName)}
          </span>
        )}
        <span className="truncate text-sm font-semibold text-[var(--ink)]">
          {orgName}
        </span>
      </div>
    );
  }

  return (
    <div
      className="lp-tenant-card flex min-w-0 items-center gap-2.5 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2 py-1.5 shadow-[var(--shadow-xs)]"
      {...(highlightKey ? { "data-demo-hl": highlightKey } : {})}
    >
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={logoUrl}
          alt=""
          className="h-7 w-auto max-w-[100px] shrink-0"
        />
      ) : (
        <span className="lp-tenant-mark flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[11px] font-semibold tracking-wide">
          {orgInitials(orgName)}
        </span>
      )}
      <div className="min-w-0">
        <p className="truncate text-[13px] font-semibold leading-4 text-[var(--ink)]">
          {orgName}
        </p>
        {workspaceSubtitle ? (
          <p className="truncate text-[11.5px] leading-4 text-[var(--ink-3)]">
            {workspaceSubtitle}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function linkClass(active: boolean, nested = false) {
  return navPillClass(active, nested);
}

function NavItemBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="lp-nav-count tabular-nums" aria-label={`${count} unread`}>
      {count > 99 ? "99+" : count}
    </span>
  );
}

function NavGroup({
  item,
  pathname,
  searchParams,
  onNavigate,
  staticNav = false,
  notificationCount,
}: {
  item: DashboardNavItem;
  pathname: string;
  searchParams: URLSearchParams;
  onNavigate?: () => void;
  staticNav?: boolean;
  notificationCount?: number | null;
}) {
  const children = item.children ?? [];
  const sectionActive = navItemActive(pathname, item.href);
  const anyChildActive = children.some((c) =>
    childActive(pathname, searchParams, c, children)
  );
  const [open, setOpen] = useState(sectionActive);

  useEffect(() => {
    if (sectionActive) setOpen(true);
  }, [sectionActive, pathname]);

  const active = sectionActive || anyChildActive;
  const showBadge =
    item.iconKey === "notifications" && (notificationCount ?? 0) > 0;

  const labelInner = (
    <>
      <DashboardNavIcon
        iconKey={item.iconKey}
        active={active}
        className="h-4 w-4 shrink-0 text-[var(--ink-3)] [.app-nav-active_&]:text-[var(--primary)]"
      />
      <span className="min-w-0 flex-1 truncate">{item.label}</span>
      {showBadge ? (
        <NavItemBadge count={notificationCount ?? 0} />
      ) : null}
    </>
  );

  if (children.length === 0) {
    if (staticNav) {
      return (
        <span
          className={linkClass(navItemActive(pathname, item.href))}
          aria-current={navItemActive(pathname, item.href) ? "page" : undefined}
        >
          {labelInner}
        </span>
      );
    }
    return (
      <Link
        href={item.href}
        onClick={onNavigate}
        className={linkClass(navItemActive(pathname, item.href))}
        aria-current={navItemActive(pathname, item.href) ? "page" : undefined}
      >
        {labelInner}
      </Link>
    );
  }

  return (
    <div className="flex flex-col gap-0.5">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          linkClass(sectionActive && !anyChildActive),
          "flex w-full items-center gap-2 text-left"
        )}
      >
        {labelInner}
        <ChevronDown
          className={cn(
            "h-3.5 w-3.5 shrink-0 opacity-70 transition-transform",
            open ? "rotate-0" : "-rotate-90"
          )}
          strokeWidth={1.6}
          aria-hidden
        />
      </button>
      {open ? (
        <div
          className="ml-5 flex flex-col gap-0.5 border-l border-[var(--line)] pl-2"
          role="group"
          aria-label={item.label}
        >
          {children.map((child) => {
            const childIsActive = childActive(
              pathname,
              searchParams,
              child,
              children
            );
            if (staticNav) {
              return (
                <span
                  key={`${child.href}:${child.label}`}
                  className={linkClass(childIsActive, true)}
                  aria-current={childIsActive ? "page" : undefined}
                >
                  {child.label}
                </span>
              );
            }
            return (
              <Link
                key={`${child.href}:${child.label}`}
                href={child.href}
                onClick={onNavigate}
                className={linkClass(childIsActive, true)}
                aria-current={childIsActive ? "page" : undefined}
              >
                {child.label}
              </Link>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

function NavGroupsInner({
  groups,
  utilities,
  pathname,
  searchParams,
  onNavigate,
  staticNav,
  notificationCount,
}: {
  groups: DashboardNavGroup[];
  utilities: DashboardNavItem[];
  pathname: string;
  searchParams: URLSearchParams;
  onNavigate?: () => void;
  staticNav?: boolean;
  notificationCount?: number | null;
}) {
  return (
    <>
      {groups.map((group) => (
        <div key={group.label} className="mb-2">
          <p className="mb-1 px-2.5 text-[11px] font-medium tracking-wide text-[var(--ink-3)]">
            {group.label}
          </p>
          <nav className="flex flex-col gap-0.5" aria-label={group.label}>
            {group.items.map((item) => (
              <NavGroup
                key={`${item.href}:${item.label}`}
                item={item}
                pathname={pathname}
                searchParams={searchParams}
                onNavigate={onNavigate}
                staticNav={staticNav}
                notificationCount={notificationCount}
              />
            ))}
          </nav>
        </div>
      ))}
      {utilities.length > 0 ? (
        <div className="mt-auto border-t border-[var(--line)] pt-2">
          <nav className="flex flex-col gap-0.5" aria-label="Workspace utilities">
            {utilities.map((item) => (
              <NavGroup
                key={`${item.href}:${item.label}`}
                item={item}
                pathname={pathname}
                searchParams={searchParams}
                onNavigate={onNavigate}
                staticNav={staticNav}
                notificationCount={notificationCount}
              />
            ))}
          </nav>
        </div>
      ) : null}
    </>
  );
}

function SidebarNav(
  props: Omit<Parameters<typeof NavGroupsInner>[0], "searchParams"> & {
    searchParams?: URLSearchParams;
  }
) {
  const liveSearchParams = useSearchParams();
  const searchParams = props.searchParams ?? liveSearchParams;

  if (props.searchParams) {
    return <NavGroupsInner {...props} searchParams={searchParams} />;
  }

  return (
    <Suspense fallback={<div className="px-2 text-sm text-[var(--ink-3)]">Loading…</div>}>
      <NavGroupsInner {...props} searchParams={searchParams} />
    </Suspense>
  );
}

function parseNavActivePath(raw: string | undefined): {
  pathname: string;
  searchParams: URLSearchParams;
} {
  if (!raw) {
    return { pathname: "", searchParams: new URLSearchParams() };
  }
  const [path, query] = raw.split("?");
  return {
    pathname: path ?? raw,
    searchParams: new URLSearchParams(query ?? ""),
  };
}

export function DashboardShell({
  orgName,
  logoUrl,
  primaryColor = FALLBACK_PRIMARY_COLOR,
  navGroups,
  navUtilities,
  headerExtra,
  headerActions,
  accountMenu,
  workspaceSubtitle,
  notificationCount,
  children,
  navActivePath,
  staticNav = false,
  brandHighlightKey,
  sandboxDemoBar = false,
}: Props) {
  const routePathname = usePathname();
  const parsedActive = parseNavActivePath(navActivePath);
  const pathname =
    (navActivePath ? parsedActive.pathname : routePathname) ?? "/dashboard";
  const navSearchParams = navActivePath ? parsedActive.searchParams : undefined;
  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawerRef = useRef<HTMLElement>(null);
  const showMobileNotify = (notificationCount ?? 0) > 0;

  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!drawerOpen) return;
    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const focusable = () =>
      Array.from(
        drawerRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex="0"]'
        ) ?? []
      ).filter((element) => element.getClientRects().length > 0);
    focusable()[0]?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setDrawerOpen(false);
      }
      if (e.key !== "Tab") return;
      const elements = focusable();
      const first = elements[0];
      const last = elements.at(-1);
      if (
        e.shiftKey &&
        (document.activeElement === first ||
          !drawerRef.current?.contains(document.activeElement))
      ) {
        e.preventDefault();
        last?.focus();
      } else if (
        !e.shiftKey &&
        (document.activeElement === last ||
          !drawerRef.current?.contains(document.activeElement))
      ) {
        e.preventDefault();
        first?.focus();
      }
    };
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => {
      if (desktop.matches) setDrawerOpen(false);
    };
    desktop.addEventListener("change", closeOnDesktop);
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
      desktop.removeEventListener("change", closeOnDesktop);
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [drawerOpen]);

  return (
    <OrgTheme
      primaryColor={primaryColor}
      className={sandboxDemoBar ? "lp-sandbox-demo" : undefined}
    >
      <a href="#workspace-main" className="lp-skip-link">
        Skip to content
      </a>
      <aside
        inert={drawerOpen}
        className="app-sidebar no-print fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-[var(--line)] bg-[var(--sidebar)] lg:flex"
      >
        <div className="px-3 pb-3 pt-3">
          <TenantHeader
            orgName={orgName}
            logoUrl={logoUrl}
            workspaceSubtitle={workspaceSubtitle}
            highlightKey={brandHighlightKey}
          />
        </div>
        <div className="flex flex-1 flex-col overflow-y-auto px-1.5 pb-3">
          <SidebarNav
            groups={navGroups}
            utilities={navUtilities}
            pathname={pathname}
            searchParams={navSearchParams}
            staticNav={staticNav}
            notificationCount={notificationCount}
          />
        </div>
      </aside>

      {drawerOpen ? (
        <div className="no-print fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-[#101828]/50"
            tabIndex={-1}
            aria-hidden="true"
            onClick={() => setDrawerOpen(false)}
          />
          <aside
            ref={drawerRef}
            id="workspace-navigation"
            className="app-sidebar absolute inset-y-0 left-0 flex w-[min(18rem,88vw)] flex-col border-r border-[var(--line)] bg-[var(--sidebar)]"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation"
          >
            <div className="flex items-start justify-between gap-2 border-b border-[var(--line)] px-3 py-3">
              <TenantHeader
                orgName={orgName}
                logoUrl={logoUrl}
                workspaceSubtitle={workspaceSubtitle}
                highlightKey={brandHighlightKey}
              />
              <button
                type="button"
                className="shrink-0 rounded-md p-2 text-[var(--ink-3)] hover:bg-[var(--hover)]"
                aria-label="Close menu"
                onClick={() => setDrawerOpen(false)}
              >
                <X className="h-5 w-5" strokeWidth={1.6} />
              </button>
            </div>
            <div className="flex flex-1 flex-col overflow-y-auto px-1.5 py-3">
              <SidebarNav
                groups={navGroups}
                utilities={navUtilities}
                pathname={pathname}
                searchParams={navSearchParams}
                staticNav={staticNav}
                notificationCount={notificationCount}
                onNavigate={() => setDrawerOpen(false)}
              />
            </div>
          </aside>
        </div>
      ) : null}

      <div className="lg:pl-60" inert={drawerOpen}>
        <header className="app-topbar no-print sticky top-0 z-20 flex h-[52px] w-full items-center gap-2 border-b border-[var(--line)] bg-[var(--surface)] px-3 sm:gap-3 sm:px-5">
          <div className="flex min-w-0 flex-1 items-center gap-1 lg:hidden">
            <button
              type="button"
              className="shrink-0 rounded-md p-2 text-[var(--ink-2)] hover:bg-[var(--hover)]"
              aria-label="Open menu"
              aria-expanded={drawerOpen}
              aria-controls="workspace-navigation"
              onClick={() => setDrawerOpen(true)}
            >
              <Menu className="h-5 w-5" strokeWidth={1.6} />
            </button>
            <TenantHeader
              orgName={orgName}
              logoUrl={logoUrl}
              compact
              highlightKey={brandHighlightKey}
            />
          </div>

          <WorkspaceBreadcrumb orgName={orgName} />

          <div className="hidden min-w-0 flex-1 items-center justify-center px-4 lg:flex">
            {headerExtra}
          </div>

          <button
            type="button"
            className="ml-auto rounded-md p-2 text-[var(--ink-2)] hover:bg-[var(--hover)] sm:hidden"
            aria-label="Open search"
            onClick={() => {
              const trigger = document.querySelector<HTMLButtonElement>(
                '[data-workspace-search-trigger="true"]'
              );
              trigger?.click();
            }}
          >
            <Search className="h-5 w-5" strokeWidth={1.6} />
          </button>

          <Link
            href="/dashboard/notifications"
            className="relative rounded-md p-2 text-[var(--ink-2)] hover:bg-[var(--hover)] lg:hidden"
            aria-label="Notifications"
          >
            <Bell className="h-5 w-5" strokeWidth={1.6} />
            {showMobileNotify ? (
              <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-[var(--danger)]" />
            ) : null}
          </Link>

          <div className="hidden shrink-0 items-center gap-2 lg:flex">
            {headerActions}
            {accountMenu}
          </div>

          <div className="shrink-0 sm:hidden">{accountMenu}</div>
        </header>

        <main
          id="workspace-main"
          tabIndex={-1}
          className="lp-workspace-main mx-auto w-full max-w-6xl flex-1 px-4 py-5 md:px-6 md:py-6"
        >
          {children}
        </main>
      </div>
    </OrgTheme>
  );
}