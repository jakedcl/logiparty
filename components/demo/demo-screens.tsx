"use client";

import { JobProgress } from "@/components/jobs/job-progress";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { OrgTheme } from "@/components/layout/org-theme";
import { PortalNav, type PortalNavId } from "@/components/layout/portal-nav";
import { WorkspaceOverview } from "@/components/layout/workspace-overview";
import { SegmentedControl } from "@/components/marketing/segmented-control";
import { StatusBadge } from "@/components/ui/status-badge";
import { TwoLineCell } from "@/components/ui/two-line-cell";
import { WindowToolbar } from "@/components/ui/window-chrome";
import {
  DEMO_CLIENTS,
  DEMO_CREW,
  DEMO_FLEET,
  DEMO_FEATURED_JOB,
  DEMO_INVENTORY_CLIENT,
  DEMO_INVENTORY_ORG,
  DEMO_JOB_LINES,
  DEMO_JOBS,
  DEMO_MY_JOBS,
  DEMO_NEEDS,
  DEMO_ORG,
  DEMO_PORTAL_JOBS,
  DEMO_TEAM,
} from "@/lib/demo/scenario";
import type { DemoScreenId } from "@/lib/demo/steps";
import type { SessionMembership } from "@/lib/auth/permissions";
import {
  DEMO_MANAGER_MEMBERSHIP,
  DEMO_STAFF_MEMBERSHIP,
  buildDashboardNavStructure,
  demoStaffPathForScreen,
} from "@/lib/navigation/dashboard-nav";

function DemoAccountLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="max-w-[10rem] truncate text-xs text-[var(--muted)] sm:max-w-none">
      {children}
    </p>
  );
}

function DemoDashboardFrame({
  screen,
  membership,
  staffTags = [],
  accountLabel,
  children,
}: {
  screen: DemoScreenId;
  membership: SessionMembership;
  staffTags?: readonly string[];
  accountLabel: string;
  children: React.ReactNode;
}) {
  const { groups, utilities } = buildDashboardNavStructure(membership, staffTags);
  return (
    <div className="h-full min-h-0 overflow-auto">
      <DashboardShell
        orgName={DEMO_ORG.name}
        primaryColor={DEMO_ORG.primary}
        navGroups={groups}
        navUtilities={utilities}
        workspaceSubtitle="Demo workspace"
        navActivePath={demoStaffPathForScreen(screen)}
        staticNav
        brandHighlightKey="brand"
        accountMenu={<DemoAccountLabel>{accountLabel}</DemoAccountLabel>}
      >
        {children}
      </DashboardShell>
    </div>
  );
}

function DemoPortalFrame({
  activeId,
  children,
}: {
  activeId: PortalNavId;
  children: React.ReactNode;
}) {
  return (
    <OrgTheme primaryColor={DEMO_ORG.primary} className="flex h-full min-h-0 flex-col">
      <WindowToolbar as="header" className="shrink-0" data-demo-hl="portal-brand">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3.5 md:px-6">
          <div className="min-w-0">
            <p className="truncate text-lg font-semibold tracking-tight text-[var(--lp-fg)]">
              {DEMO_ORG.name}
            </p>
            <p className="truncate text-xs text-[var(--lp-muted)]">Summit Brands</p>
          </div>
          <DemoAccountLabel>Alex Chen</DemoAccountLabel>
        </div>
        <div className="mx-auto hidden max-w-3xl px-4 pb-3.5 sm:block md:px-6">
          <PortalNav activeId={activeId} staticNav />
        </div>
      </WindowToolbar>

      <main className="mx-auto min-h-0 w-full max-w-3xl flex-1 overflow-auto px-4 py-6 pb-24 md:px-6 md:py-8 sm:pb-8">
        {children}
      </main>

      <WindowToolbar
        as="nav"
        className="fixed inset-x-0 bottom-0 z-10 border-t sm:hidden"
        aria-label="Portal navigation"
      >
        <div className="mx-auto max-w-3xl px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom,0px))]">
          <PortalNav activeId={activeId} staticNav />
        </div>
      </WindowToolbar>
    </OrgTheme>
  );
}

function Table({
  headers,
  rows,
  hlKey,
}: {
  headers: string[];
  rows: React.ReactNode[][];
  hlKey?: string;
}) {
  return (
    <div data-demo-hl={hlKey} className="lp-surface overflow-hidden">
      <table className="lp-table">
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td
                  key={j}
                  className={j === 0 ? "lp-cell-strong" : "app-table-meta"}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Tabs({
  items,
  active,
  hlKey,
}: {
  items: string[];
  active: string;
  hlKey?: string;
}) {
  return (
    <div data-demo-hl={hlKey}>
      <SegmentedControl
        className="m-seg-wrap-wide"
        ariaLabel="Sections"
        value={active}
        segments={items.map((t) => ({ id: t, label: t }))}
      />
    </div>
  );
}

export function DemoScreen({ screen }: { screen: DemoScreenId }) {
  if (screen === "portal-jobs" || screen === "portal-inventory") {
    return (
      <DemoPortalFrame activeId={screen === "portal-inventory" ? "inventory" : "jobs"}>
        {screen === "portal-jobs" ? (
          <>
            <h2 className="lp-page-title text-lg">Your jobs</h2>
            <p className="lp-page-sub text-xs">
              Request work. Track status. Upload docs.
            </p>
            <div className="mt-4">
              <Table
                headers={["Job", "Date", "Status"]}
                rows={DEMO_PORTAL_JOBS.map((j) => [
                  <TwoLineCell key={j.id} primary={j.name} />,
                  j.when,
                  <StatusBadge key={`${j.id}-status`} status={j.status} kind="job" />,
                ])}
              />
            </div>
          </>
        ) : (
          <>
            <h2 className="lp-page-title text-lg">Your inventory</h2>
            <p className="lp-page-sub text-xs">
              Stored with {DEMO_ORG.shortName}. Request changes anytime.
            </p>
            <div data-demo-hl="portal-inv" className="mt-4">
              <Table
                headers={["SKU", "Name", "Qty"]}
                rows={DEMO_INVENTORY_CLIENT.map((i) => [
                  i.sku,
                  i.name,
                  String(i.qty),
                ])}
              />
            </div>
          </>
        )}
      </DemoPortalFrame>
    );
  }

  if (screen === "my-jobs") {
    return (
      <DemoDashboardFrame
        screen={screen}
        membership={DEMO_STAFF_MEMBERSHIP}
        accountLabel="Chris Park · Staff"
      >
        <h2 className="lp-page-title text-lg">My Jobs</h2>
        <p className="lp-page-sub text-xs">Only jobs you’re assigned to.</p>
        <div data-demo-hl="my-jobs" className="mt-4">
          <Table
            headers={["Job", "When", "Status"]}
            rows={DEMO_MY_JOBS.map((j) => [
              <TwoLineCell key={j.id} primary={j.name} secondary={j.client} />,
              j.when,
              <StatusBadge key={`${j.id}-status`} status={j.status} kind="job" />,
            ])}
          />
        </div>
      </DemoDashboardFrame>
    );
  }

  const managerFrame = (content: React.ReactNode) => (
    <DemoDashboardFrame
      screen={screen}
      membership={DEMO_MANAGER_MEMBERSHIP}
      accountLabel="Morgan Hale · Manager"
    >
      {content}
    </DemoDashboardFrame>
  );

  if (screen === "dashboard") {
    return managerFrame(
      <>
        <h2 className="lp-page-title text-lg">Good morning, Morgan</h2>
        <p className="lp-page-sub text-xs">{DEMO_ORG.name}</p>
        <div className="mt-5">
          <WorkspaceOverview
            attentionCount={DEMO_NEEDS.length}
            activeCount={DEMO_JOBS.filter((job) => job.status === "upcoming" || job.status === "ready").length}
            readyCount={DEMO_JOBS.filter((job) => job.status === "ready").length}
          />
        </div>
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <div data-demo-hl="needs">
            <p className="lp-section-title mb-2">Needs attention</p>
            <ul className="lp-list text-xs">
              {DEMO_NEEDS.map((n) => (
                <li key={n.title}>
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--subtle)]">
                    {n.kind}
                  </p>
                  <p className="font-medium text-[var(--foreground)]">
                    {n.title}
                  </p>
                  <p className="text-[11px] text-[var(--subtle)]">{n.detail}</p>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="lp-section-title mb-2">Upcoming work</p>
            <Table
              headers={["Job", "Status", "When"]}
              rows={DEMO_JOBS.filter((j) =>
                ["upcoming", "ready"].includes(j.status)
              ).map((j) => [
                <TwoLineCell
                  key={j.id}
                  primary={j.name}
                  secondary={j.client}
                />,
                <StatusBadge key={`${j.id}-status`} status={j.status} kind="job" />,
                j.when,
              ])}
            />
          </div>
        </div>
      </>
    );
  }

  if (screen === "jobs") {
    return managerFrame(
      <>
        <h2 className="lp-page-title text-lg">Jobs</h2>
        <p className="lp-page-sub text-xs">List · Calendar</p>
        <div data-demo-hl="statuses" className="mt-4">
          <Table
            headers={["Job", "When", "Status"]}
            rows={DEMO_JOBS.filter((j) => j.status !== "denied").map((j) => [
              <TwoLineCell key={j.id} primary={j.name} secondary={j.client} />,
              j.when,
              <StatusBadge key={`${j.id}-status`} status={j.status} kind="job" />,
            ])}
          />
        </div>
      </>
    );
  }

  if (screen === "job") {
    return managerFrame(
      <>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="lp-page-title text-lg">{DEMO_FEATURED_JOB.name}</h2>
          <StatusBadge status="ready" kind="job" />
        </div>
        <p className="lp-page-sub text-xs">
          {DEMO_FEATURED_JOB.client} · {DEMO_FEATURED_JOB.when} · POC {DEMO_FEATURED_JOB.poc}
        </p>
        <div className="mt-5">
          <JobProgress
            inventoryLines={DEMO_JOB_LINES.map((line) => ({ quantityAssigned: line.assigned, quantityLoaded: line.loaded }))}
            fleetCount={2}
            loadInCrewCount={DEMO_CREW.filter((crew) => crew.phase === "Load-in").length}
            loadOutCrewCount={DEMO_CREW.filter((crew) => crew.phase === "Load-out").length}
          />
        </div>
        <div className="mt-4">
          <Tabs
            hlKey="tabs"
            active="Inventory"
            items={[
              "Summary",
              "Locations",
              "Inventory",
              "Fleet",
              "Crew",
              "Documents",
            ]}
          />
        </div>
        <div data-demo-hl="loaded" className="mt-4">
          <Table
            headers={["Source", "Item", "Assigned", "Loaded"]}
            rows={DEMO_JOB_LINES.map((l) => [
              l.source,
              l.name,
              String(l.assigned),
              <span
                key={l.name}
                className="font-semibold text-[var(--success)]"
              >
                {l.loaded}
              </span>,
            ])}
          />
        </div>
        <div data-demo-hl="crew" className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <p className="lp-section-title mb-2">Fleet</p>
            <ul className="lp-list text-xs">
              {DEMO_FLEET.slice(0, 2).map((f) => (
                <li key={f.name}>
                  {f.name}{" "}
                  <span className="text-[var(--subtle)]">· {f.plate}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="lp-section-title mb-2">Crew</p>
            <ul className="lp-list text-xs">
              {DEMO_CREW.map((c) => (
                <li key={`${c.name}-${c.phase}`}>
                  {c.name}{" "}
                  <span className="text-[var(--subtle)]">
                    · {c.phase} · {c.role}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </>
    );
  }

  if (screen === "inventory") {
    return managerFrame(
      <>
        <h2 className="lp-page-title text-lg">Inventory</h2>
        <div className="mt-4">
          <Tabs
            hlKey="tabs-inv"
            active="Client"
            items={["Client", "Equipment", "Fleet"]}
          />
        </div>
        <p className="mt-4 text-sm font-semibold">Summit Brands</p>
        <div className="mt-3">
          <Table
            headers={["SKU", "Name", "Qty"]}
            rows={DEMO_INVENTORY_CLIENT.map((i) => [
              i.sku,
              i.name,
              String(i.qty),
            ])}
          />
        </div>
        <p className="mt-4 text-xs font-semibold text-[var(--subtle)]">
          Equipment (yours) · {DEMO_INVENTORY_ORG.length} items · Fleet ·{" "}
          {DEMO_FLEET.length} vehicles
        </p>
      </>
    );
  }

  if (screen === "notifications") {
    return managerFrame(
      <>
        <h2 className="lp-page-title text-lg">Notifications</h2>
        <div data-demo-hl="inbox" className="mt-4">
          <ul className="lp-list">
            {DEMO_NEEDS.map((n) => (
              <li
                key={n.title}
                className="flex items-center justify-between gap-3"
              >
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--subtle)]">
                    {n.kind}
                  </p>
                  <p className="text-xs font-medium">{n.title}</p>
                  <p className="text-[11px] text-[var(--subtle)]">{n.detail}</p>
                </div>
                <span className="shrink-0 text-[11px] font-semibold text-[var(--primary)]">
                  Review
                </span>
              </li>
            ))}
          </ul>
        </div>
      </>
    );
  }

  return managerFrame(
    <div data-demo-hl="people">
      <h2 className="lp-page-title text-lg">Team</h2>
      <div className="mt-3">
        <Table
          headers={["Name", "Role", "Tags"]}
          rows={DEMO_TEAM.map((t) => [t.name, t.role, t.tags])}
        />
      </div>
      <h2 className="lp-page-title mt-6 text-lg">Clients</h2>
      <div className="mt-3 space-y-3">
        {DEMO_CLIENTS.map((c) => (
          <div key={c.company} className="lp-surface p-3">
            <p className="text-sm font-semibold">{c.company}</p>
            <p className="mt-1 text-xs text-[var(--subtle)]">
              {c.contacts.map((x) => `${x.name} (${x.title})`).join(" · ")}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}