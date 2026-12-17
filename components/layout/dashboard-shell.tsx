"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { ChevronDown, Menu, X } from "lucide-react";
import { OrgTheme } from "@/components/layout/org-theme";
import { cn } from "@/lib/utils";
import { navPillClass } from "@/components/ui/nav-pill";
import { FALLBACK_PRIMARY_COLOR } from "@/lib/theme/primary-color";

export type DashboardNavChild = {
  href: string;
  label: string;
  /** Query match for active child (e.g. tab=client on inventory hub). */
  tab?: string;
};

export type DashboardNavItem = {
  href: string;
  label: string;
  children?: DashboardNavChild[];
};

type Props = {
  orgName: string;
  logoUrl?: string | null;
  primaryColor?: string;
  navItems: DashboardNavItem[];
  /** Optional center header slot (e.g. search). */
  headerExtra?: React.ReactNode;
  /** Name/role control (dropdown with profile + sign out) */
  accountMenu: React.ReactNode;
  children: React.ReactNode;
  /**
   * Override route used for active nav styling (e.g. public demo without routing).
   * May include `?tab=` for inventory sub-nav.
   */
  navActivePath?: string;
  /** Render nav labels without links (public demo). */
  staticNav?: boolean;
  /** Optional `data-demo-hl` on workspace brand (guided tour). */
  brandHighlightKey?: string;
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
  // Default tab when ?tab= missing: first sibling with a tab
  if (!current) {
    const first = siblings.find((s) => s.tab)?.tab;
    return first === child.tab;
  }
  return false;
}

function Brand({
  orgName,
  logoUrl,
  /** Horizontal beside logo — only for the sticky mobile top bar */
  inline = false,
  onInk = false,
  highlightKey,
}: {
  orgName: string;
  logoUrl?: string | null;
  inline?: boolean;
  onInk?: boolean;
  highlightKey?: string;
}) {
  const nameClass = onInk
    ? "text-[var(--sidebar-fg)]"
    : "text-[var(--foreground)]";

  if (inline) {
    return (
      <div
        className="flex min-w-0 items-center gap-2"
        {...(highlightKey ? { "data-demo-hl": highlightKey } : {})}
      >
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logoUrl}
            alt={orgName}
            className="h-7 w-auto max-w-[100px] shrink-0"
          />
        ) : null}
        <span
          className={cn(
            "line-clamp-2 text-sm font-semibold leading-snug tracking-tight sm:text-base",
            nameClass
          )}
        >
          {orgName}
        </span>
      </div>
    );
  }

  return (
    <div
      className="flex min-w-0 flex-col items-start gap-2.5"
      {...(highlightKey ? { "data-demo-hl": highlightKey } : {})}
    >
      {logoUrl ? (
        <div className="rounded-md bg-white px-2 py-1.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={logoUrl}
            alt={orgName}
            className="h-8 w-auto max-w-[140px] shrink-0"
          />
        </div>
      ) : null}
      <span
        className={cn(
          "whitespace-normal break-words text-balance text-[0.9375rem] font-semibold leading-snug tracking-tight",
          nameClass
        )}
      >
        {orgName}
      </span>
    </div>
  );
}

function linkClass(active: boolean, nested = false) {
  return navPillClass(active, nested);
}

function NavGroup({
  item,
  pathname,
  searchParams,
  onNavigate,
  staticNav = false,
}: {
  item: DashboardNavItem;
  pathname: string;
  searchParams: URLSearchParams;
  onNavigate?: () => void;
  staticNav?: boolean;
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

  if (children.length === 0) {
    const active = sectionActive;
    if (staticNav) {
      return (
        <span
          className={linkClass(active)}
          aria-current={active ? "page" : undefined}
        >
          {item.label}
        </span>
      );
    }
    return (
      <Link
        href={item.href}
        onClick={onNavigate}
        className={linkClass(active)}
        aria-current={active ? "page" : undefined}
      >
        {item.label}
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
          "flex w-full items-center justify-between gap-2 text-left"
        )}
      >
        <span>{item.label}</span>
        <ChevronDown
          className={cn(
            "h-3.5 w-3.5 shrink-0 opacity-70 transition-transform",
            open ? "rotate-0" : "-rotate-90"
          )}
          strokeWidth={2}
          aria-hidden
        />
      </button>
      {open ? (
        <div
          className="ml-2 flex flex-col gap-0.5 border-l border-[var(--lp-line)] pl-1.5"
          role="group"
          aria-label={item.label}
        >
          {children.map((child) => {
            const active = childActive(
              pathname,
              searchParams,
              child,
              children
            );
            if (staticNav) {
              return (
                <span
                  key={`${child.href}:${child.label}`}
                  className={linkClass(active, true)}
                  aria-current={active ? "page" : undefined}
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
                className={linkClass(active, true)}
                aria-current={active ? "page" : undefined}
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

function NavLinksInner({
  items,
  pathname,
  searchParams,
  onNavigate,
  staticNav,
}: {
  items: DashboardNavItem[];
  pathname: string;
  searchParams: URLSearchParams;
  onNavigate?: () => void;
  staticNav?: boolean;
}) {
  return (
    <nav className="flex flex-col gap-0.5 px-2" aria-label="Dashboard">
      {items.map((item) => (
        <NavGroup
          key={`${item.href}:${item.label}`}
          item={item}
          pathname={pathname}
          searchParams={searchParams}
          onNavigate={onNavigate}
          staticNav={staticNav}
        />
      ))}
    </nav>
  );
}

function NavLinks(props: {
  items: DashboardNavItem[];
  pathname: string;
  searchParams?: URLSearchParams;
  onNavigate?: () => void;
  staticNav?: boolean;
}) {
  const liveSearchParams = useSearchParams();
  const searchParams = props.searchParams ?? liveSearchParams;

  if (props.searchParams) {
    return <NavLinksInner {...props} searchParams={searchParams} />;
  }

  return (
    <Suspense
      fallback={
        <nav className="flex flex-col gap-0.5 px-2" aria-label="Dashboard">
          {props.items.map((item) => (
            props.staticNav ? (
              <span
                key={`${item.href}:${item.label}`}
                className={linkClass(navItemActive(props.pathname, item.href))}
              >
                {item.label}
              </span>
            ) : (
              <Link
                key={`${item.href}:${item.label}`}
                href={item.href}
                onClick={props.onNavigate}
                className={linkClass(navItemActive(props.pathname, item.href))}
              >
                {item.label}
              </Link>
            )
          ))}
        </nav>
      }
    >
      <NavLinksInner {...props} searchParams={searchParams} />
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
  navItems,
  headerExtra,
  accountMenu,
  children,
  navActivePath,
  staticNav = false,
  brandHighlightKey,
}: Props) {
  const routePathname = usePathname();
  const parsedActive = parseNavActivePath(navActivePath);
  const pathname = navActivePath ? parsedActive.pathname : routePathname;
  const navSearchParams = navActivePath ? parsedActive.searchParams : undefined;
  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!drawerOpen) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusable = () => Array.from(drawerRef.current?.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), [tabindex="0"]'
    ) ?? []).filter((element) => element.getClientRects().length > 0);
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
      if (e.shiftKey && (document.activeElement === first || !drawerRef.current?.contains(document.activeElement))) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && (document.activeElement === last || !drawerRef.current?.contains(document.activeElement))) {
        e.preventDefault();
        first?.focus();
      }
    };
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => { if (desktop.matches) setDrawerOpen(false); };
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
    <OrgTheme primaryColor={primaryColor}>
      <a href="#workspace-main" className="lp-skip-link">Skip to content</a>
      {/* Tenant identity remains the workspace brand. */}
      <aside inert={drawerOpen} className="app-sidebar no-print fixed inset-y-0 left-0 z-30 hidden w-56 flex-col bg-[var(--sidebar)] lg:flex">
        <div className="border-b border-[var(--lp-line)] px-4 py-5">
          <Brand
            orgName={orgName}
            logoUrl={logoUrl}
            onInk
            highlightKey={brandHighlightKey}
          />
        </div>
        <div className="flex-1 overflow-y-auto py-3">
          <NavLinks
            items={navItems}
            pathname={pathname}
            searchParams={navSearchParams}
            staticNav={staticNav}
          />
        </div>
      </aside>

      {/* Mobile drawer */}
      {drawerOpen ? (
        <div className="no-print fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-[var(--foreground)]/50"
            tabIndex={-1}
            aria-hidden="true"
            onClick={() => setDrawerOpen(false)}
          />
          <aside
            ref={drawerRef}
            id="workspace-navigation"
            className="app-sidebar absolute inset-y-0 left-0 flex w-[min(18rem,85vw)] flex-col"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation"
          >
            <div className="flex items-start justify-between gap-2 border-b border-[var(--lp-line)] px-4 py-4">
              <Brand
                orgName={orgName}
                logoUrl={logoUrl}
                onInk
                highlightKey={brandHighlightKey}
              />
              <button
                type="button"
                className="shrink-0 rounded-md p-2 text-[var(--sidebar-muted)] hover:bg-[var(--sidebar-hover)] hover:text-[var(--sidebar-fg)]"
                aria-label="Close menu"
                onClick={() => setDrawerOpen(false)}
              >
                <X className="h-5 w-5" strokeWidth={1.75} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto py-3">
              <NavLinks
                items={navItems}
                pathname={pathname}
                searchParams={navSearchParams}
                staticNav={staticNav}
                onNavigate={() => setDrawerOpen(false)}
              />
            </div>
          </aside>
        </div>
      ) : null}

      <div className="lg:pl-56" inert={drawerOpen}>
        <header className="app-topbar no-print sticky top-0 z-20 flex h-12 items-center gap-2 border-b border-[var(--border-subtle)] px-3 sm:gap-3 sm:px-5">
          <div className="flex min-w-0 flex-1 items-center gap-1.5 lg:hidden">
            <button
              type="button"
              className="shrink-0 rounded-md p-2 text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--foreground)]"
              aria-label="Open menu"
              aria-expanded={drawerOpen}
              aria-controls="workspace-navigation"
              onClick={() => setDrawerOpen(true)}
            >
              <Menu className="h-5 w-5" strokeWidth={1.75} />
            </button>
            <Brand
              orgName={orgName}
              logoUrl={logoUrl}
              inline
              highlightKey={brandHighlightKey}
            />
          </div>
          <div className="flex shrink-0 items-center justify-center sm:min-w-0 sm:flex-1 sm:px-2">
            {headerExtra}
          </div>
          <div className="flex shrink-0 items-center">{accountMenu}</div>
        </header>

        <main id="workspace-main" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 md:px-6 md:py-8">
          {children}
        </main>
      </div>
    </OrgTheme>
  );
}
