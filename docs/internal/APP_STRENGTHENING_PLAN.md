# App strengthening plan — UI and ops clarity

**Purpose:** Ordered, bite-sized work items to make LogiParty’s **existing** product easier to read and faster to run day to day. Documentation only in this file until Jake assigns a part to a coding agent. No new “product lines” unless they reuse data the app already has.

> **How to start an agent:** Implement part **`{PART_ID}`** from `docs/internal/APP_STRENGTHENING_PLAN.md` only. One part, one PR. Do not merge unless Jake says so.

**Read before coding any part:** `AGENTS.md` → `docs/internal/HOW_TO_BUILD.md` → `docs/internal/APP_CONTEXT.md` → this file’s part section. Touch `docs/SCHEMA.md` only if the part truly needs schema (default: avoid).

**Historical context:** The 16-step warehouse/billing plan in [MASTER_PLAN.md](MASTER_PLAN.md) shipped 2026-12-16. This plan picks up **presentation, consistency, and wiring** on top of that foundation.

---

## Goal

Strengthen what LogiParty already does: jobs, dispatch, inventory, fleet, crew, portal, quotes/invoices, and reports. Managers and warehouse staff should scan lists quickly, fix gaps (missing truck, missing crew, obvious schedule clashes) without learning a new system, and jump into the job record they already trust.

## Product rule (Jake)

Some mockup ideas look cool but add **planning, data entry, or training** for people whose job is to load the truck and go. Helpers like 3D load planning, Tetris-style rearrange, or multi-step “pipelines” must **never** be required—they are at most optional niches and often not worth building.

Apply that filter everywhere: prefer **less UI**, **fewer mandatory fields**, and **reuse of existing server actions and queries**. Do not add parallel workflows when the job detail page already owns the truth.

---

## Honest read of the app today (Dec 2026)

Built from `app/(tenant)/`, `components/`, and `lib/actions/` on `main`. Strengths first, then where clarity or consistency still lags.

| Area | Primary routes / files | What works | Where it’s weak |
|------|------------------------|------------|-----------------|
| **Staff dashboard home** | `app/(tenant)/dashboard/page.tsx`, `components/dashboard/*`, `components/layout/workspace-overview.tsx` | Role-aware welcome, Needs attention, dispatch teaser, KPI-style overview | Dispatch teaser (`dashboard-dispatch-card.tsx`) is a second, shorter table—not the same density/stacking as `/dashboard/dispatch`; mixed typography (`lp-page-title` vs inline cards) |
| **Jobs list & calendar** | `app/(tenant)/dashboard/jobs/page.tsx`, `components/jobs/jobs-list-table.tsx`, `jobs-month-calendar.tsx`, `jobs-view-toggle.tsx` | `DataTable` + `TwoLineCell` on list; month calendar by `job_start` | Calendar is month-only; list still uses legacy `text-neutral-*` in places; no client grouping on the list (client is only secondary line); draft hint styling inconsistent with `StatusBadge` |
| **Job detail** | `app/(tenant)/dashboard/jobs/[id]/page.tsx`, `components/jobs/job-*` | Single-page grid, auto-ready banner, requirements, return check-in, duplicate, print/pull list | **Largest inconsistency:** inventory/crew/fleet use hand-rolled `<table>` and `text-neutral-*` forms, not shared `DataTable` / ink tokens; assignment still **only** here—dispatch cannot assign truck/crew without navigation |
| **Dispatch** | `app/(tenant)/dashboard/dispatch/page.tsx`, `components/dispatch/dispatch-day-table.tsx`, `lib/jobs/dispatch.ts`, `lib/actions/dispatch.ts` | Today + tomorrow load-in/out in NY tz; venue pick heuristic; `TwoLineCell` for job+client; mobile cards | Venue is a flat column (not stacked under job); truck shown as comma list; crew is **count only**; no problems strip; no inline assign; no fleet overlap hint (locks exist in `lib/jobs/fleet-locks.ts` at assign time only) |
| **My Jobs (crew)** | `app/(tenant)/dashboard/my-jobs/*`, `my-jobs-list-table.tsx` | Same list patterns as manager jobs; field upload on detail | Detail pages mirror job panels with same neutral-table drift |
| **Notifications** | `app/(tenant)/dashboard/notifications/page.tsx`, `components/notifications/notifications-inbox-table.tsx` | Dense inbox kinds (draft, inventory request, notes, quotes) | Table styling aligned with older neutral palette; actions are links away, not quick-resolve where safe |
| **Inventory hub** | `app/(tenant)/dashboard/inventory/page.tsx`, `client-inventory/*`, `org-inventory/*`, `fleet/*` | Tabs Client \| Equipment \| Fleet; CSV import; receive flow; photos and location on client items | Equipment/Fleet tables vary in column width and secondary text; receive/receipts UI is busy compared to dispatch target density |
| **Client inventory (standalone)** | `app/(tenant)/dashboard/client-inventory/page.tsx` | Overlaps hub tab; pending requests panel | Two entry points (sidebar inventory vs legacy redirect) — keep one mental model in UI copy only |
| **Clients** | `app/(tenant)/dashboard/clients/page.tsx`, `components/clients/client-companies-list.tsx` | Company + contacts nested tables | Contacts table is plain; invite/add patterns differ from Team page |
| **Team** | `app/(tenant)/dashboard/team/page.tsx`, `components/team/*` | Tags, invites, roles | Heavy `neutral-*` forms; not using `PageHeader` / `RowActionsMenu` consistency everywhere |
| **Availability** | `app/(tenant)/dashboard/settings/time-off/page.tsx`, `components/settings/time-off-panel.tsx` | Manager approve/deny; crew picker respects approved time off (`lib/actions/job-crew.ts`) | No calendar/timeline view—and **should not get a heavy one**; list readability only |
| **Quotes & invoices** | `app/(tenant)/dashboard/quotes/page.tsx`, `invoices/page.tsx`, `invoices/storage/page.tsx` | `DataTable` on quotes list; commercial settings | Quotes/invoices headers still ad-hoc `text-2xl` / `text-neutral-500` instead of `PageHeader`; detail pages are form-heavy (acceptable) but tables on list pages could match dispatch |
| **Reports** | `app/(tenant)/dashboard/reports/page.tsx`, `components/reports/reports-dashboard.tsx`, `out-late-tables.tsx` | Job status bars, out now / returning late, crew/fleet utilization | Utilization charts are manager insight—not crew UI; tables not unified with `DataTable` mobile cards |
| **Settings** | `app/(tenant)/dashboard/settings/page.tsx`, `components/settings/*` | Hub for profile, time off, activity, commercial, billing | Mixed chrome between hub links and inner pages |
| **Client portal** | `app/(tenant)/portal/*`, `components/portal/*` | White-label shell, list-first jobs/inventory, requests, notes, quotes/invoices | Portal tables lag staff polish (`portal-jobs-list-table.tsx`, inventory); some `neutral-*` labels |
| **Demo / marketing** | `app/(marketing)/demo/page.tsx` → redirect, `lib/demo/steps.ts`, `components/demo/*`, `components/marketing/*` | Hosted try-it demo on separate origin; tour steps mock staff screens | Static mocks in `demo-screens.tsx` use older `lp-table text-xs`—not representative of post-strengthening UI |
| **Help** | `app/(tenant)/dashboard/help/page.tsx` | Escape hatch | Low priority; keep in sync when nav changes |

**Connections that already exist but the UI underplays**

- Dispatch rows link to job detail, but **fleet/crew assignment** only exists on `jobs/[id]/page.tsx` (`assignFleetToJob`, `addJobAssignment` in `lib/actions/job-fleet.ts`, `lib/actions/job-crew.ts`).
- **Inventory double-booking** is blocked on activation (`lib/jobs/activation.ts`, `activation-guard.ts`); **fleet** blocked on assign (`fleet-locks.ts`)—neither surfaces on the dispatch board.
- **Jobs calendar** (`lib/jobs/calendar.ts`) already powers month view—can inform a **week context** for dispatch without new tables.
- **Reports** already compute fleet utilization and out/late (`lib/actions/reports.ts`, `out-late-report.ts`)—dispatch problems bar should **summarize**, not duplicate full reports.

---

## Design direction — one lean system

Reuse and extend what shipped in A16 (`app/globals.css` `.lp-app`, `--ink`, `--ink-2`, `--ink-3`) and later dispatch work. **Do not** introduce a second theme per page.

| Topic | Direction | Anchor files |
|-------|-----------|--------------|
| **Type hierarchy** | Page title: `PageHeader` + `lp-page-title`. Section: `app-section-label` or `lp-section-title` + `lp-section-meta`. Body: 13–14px; metadata: `text-xs` at `--ink-3`. | `components/ui/page-header.tsx`, `app/globals.css` |
| **Stacked cells** | Primary line medium weight `--ink`; secondary line `--ink-3`, max 2 lines `line-clamp-2`. Use `TwoLineCell` in every dense list. | `components/ui/two-line-cell.tsx` |
| **Tables** | Prefer `DataTable` + `SurfaceCard` wrapper; desktop `lp-table`; mobile stacked cards via `mobileCard`. Row tap → detail or sheet. | `components/ui/data-table.tsx`, `surface-card.tsx` |
| **Secondary data in rows** | Prefer stacking (job + client + venue) over extra columns on narrow layouts; hide low-priority columns on mobile with `hideOnDesktop` + rich `mobileCard`. | `dispatch-day-table.tsx` (target reference) |
| **Buttons** | Primary actions: existing `Button` sizes `sm` default in tables; ghost/quiet for row actions. Avoid full-width heavy buttons in table toolbars. | `components/ui/button.tsx` |
| **Icons** | Lucide via `dashboard-nav-icons.tsx`; 16px in rows, 20px in nav; `--ink-3` default, `--ink` on hover. | `components/layout/dashboard-nav-icons.tsx` |
| **Status** | Always `StatusBadge`; unassigned truck/crew: `UnassignedBadge`. | `components/ui/status-badge.tsx`, `unassigned-badge.tsx` |
| **Empty states** | `app-empty` copy; one line, no illustration sprawl. | `app/globals.css` `.app-empty` |
| **Spacing** | Page sections `space-y-8`; inside cards minimal padding; tables without extra card-in-card chrome. | Existing dashboard pages |
| **Forms in panels** | View-edit pattern (`components/ui/view-edit.tsx`) on settings-style fields; inline edits in tables via row menu + expand row, not permanent input grids. | Job summary already uses view-edit |
| **Side panel** | Desktop: right sheet; mobile: `BottomSheet` (`components/ui/bottom-sheet.tsx`) for quick assign—same content both breakpoints. | Northline sandbox toolbar pattern |
| **Motion** | Subtle only; no gimmick transitions. | — |

**Migrate off:** ad-hoc `text-neutral-*` / `border-neutral-*` in staff list pages toward `var(--ink*)` and `var(--border)` so tenant primary color and contrast fixes apply everywhere.

---

## Ordered parts (one PR each)

Summary table — details below.

| Order | ID | Summary |
|-------|-----|---------|
| 1 | `UI-FOUNDATION` | Shared table/typography tokens + docs for agents |
| 2 | `UI-DISPATCH-READ` | Dispatch list readability (stacked rows, column cleanup) |
| 3 | `UI-DISPATCH-SHEET` | Side/bottom sheet: assign truck & crew from dispatch |
| 4 | `UI-DISPATCH-ALERTS` | Problems bar (unassigned + fleet overlap hints) |
| 5 | `UI-DISPATCH-WEEK` | Week context / link using existing calendar data |
| 6 | `UI-DASHBOARD` | Align home dispatch + needs attention with dispatch patterns |
| 7 | `UI-JOBS-LIST` | Jobs list + view toggle polish |
| 8 | `UI-JOB-DETAIL-TABLES` | Job detail inventory/crew/fleet → shared table primitives |
| 9 | `UI-NOTIFICATIONS` | Inbox table readability |
| 10 | `UI-INVENTORY` | Client + equipment + fleet hub tables |
| 11 | `UI-CLIENTS-TEAM` | Clients and team directory tables |
| 12 | `UI-AVAILABILITY` | Time off lists (no calendar product) |
| 13 | `UI-QUOTES-INVOICES` | Commercial list pages + storage billing panel |
| 14 | `UI-REPORTS` | Reports / out-late tables |
| 15 | `UI-MY-JOBS` | Crew list + detail scanability |
| 16 | `UI-PORTAL` | Portal jobs, inventory, quotes, invoices |
| 17 | `UI-SETTINGS-HELP` | Settings hub + help/demo hint alignment |

---

### `UI-FOUNDATION` — Shared list and type system

**Goal:** One documented pattern for dense tables and typography; remove ambiguity for follow-on parts.

**Why:** Dispatch already uses ink tokens; dozens of files still use `text-neutral-*` (grep shows job detail, team, portal, client inventory forms). Without a foundation part, later PRs will fight each other.

**Files:** `app/globals.css` (table/header/empty tweaks only if needed), `components/ui/data-table.tsx`, `two-line-cell.tsx`, `page-header.tsx`, short comment block at top of `components/ui/data-table.tsx` or `docs/internal/DESIGN_DENSITY.md` (if added, keep under ~80 lines).

**Change:** Document stacked-cell and `DataTable` mobile conventions; add optional `DataTable` props only if missing (e.g. consistent empty wrapper); normalize **one** utility class for secondary table text (e.g. `app-table-meta`); replace neutral palette on **2–3** reference files (dispatch already done—pick `jobs-list-table.tsx` + `quotes/page.tsx` as proofs).

**Do not:** New component library; dark mode; redesign sidebar shell.

**Dependencies:** None.

**Done when:** Quotes and jobs list use `--ink-*` for metadata; agent reading DESIGN note can implement a table without guessing.

**How to test (Jake):** On `nydac.localhost`, open Jobs and Quotes—dates and subtitles should look like Dispatch (muted gray from theme, not random Tailwind neutrals). Mobile width: jobs list cards still tappable.

---

### `UI-DISPATCH-READ` — Dispatch table as the reference list

**Goal:** Make `/dashboard/dispatch` the best scan line in the app: time + run type readable, job cell stacks client and venue, truck/crew columns compact.

**Why:** Jake cited dispatch as the UX north star.

**Files:** `components/dispatch/dispatch-day-table.tsx`, `lib/jobs/dispatch.ts` (only if venue string helper moves), `app/(tenant)/dashboard/dispatch/page.tsx`.

**Change:** Collapse venue into job `TwoLineCell` secondary or tertiary line; keep truck names or `UnassignedBadge`; show crew as “3 assigned” with breakdown optional in tooltip only; tighten column set; improve mobile card footer to show truck + crew state.

**Do not:** New data sources; drag-and-drop board; map view.

**Dependencies:** `UI-FOUNDATION` recommended.

**Done when:** Manager can morning-scan today/tomorrow without horizontal scrolling on laptop; unassigned rows obvious.

**How to test (Jake):** Log in as Mike on NYDAC, open Dispatch—compare to dashboard home snippet; ready jobs show truck names; missing truck shows amber unassigned badge.

---

### `UI-DISPATCH-SHEET` — Assign truck and crew without leaving dispatch

**Goal:** From a dispatch row, open a sheet to assign fleet vehicle and load-in/load-out crew using existing server actions, then return to the list.

**Why:** Cuts the main dispatch pain (jumping into full job detail for one truck).

**Files:** New `components/dispatch/dispatch-assign-sheet.tsx` (client), `dispatch-day-table.tsx`, reuse `assignFleetToJob`, `unassignFleetFromJob`, `addJobAssignment`, `listJobFleetAssignments` / crew candidates from `loadDashboardJobDetailCore` or thin new loader in `lib/actions/dispatch.ts`.

**Change:** “Assign” on row opens sheet: fleet `<select>` + crew pickers filtered by tags/availability (same rules as job detail). Save runs existing actions; `router.refresh()`. Deep link to full job detail remains.

**Do not:** Bulk assign multiple jobs; drag-from-sidebar boards; new assignment APIs.

**Dependencies:** `UI-DISPATCH-READ`.

**Done when:** Manager assigns Box Truck from dispatch sheet; job detail shows same assignment.

**How to test (Jake):** Pick upcoming job without truck on dispatch, assign vehicle in sheet, refresh—truck column updates. Crew assign respects time-off (seed a blocked user).

---

### `UI-DISPATCH-ALERTS` — Problems bar

**Goal:** Thin alert strip above dispatch tables when something needs attention today/tomorrow; hidden when empty.

**Why:** Surfaces unassigned runs and obvious fleet double-book **without** a separate “command center” product.

**Files:** `lib/jobs/dispatch-alerts.ts` (new pure helpers), `lib/actions/dispatch.ts`, `components/dispatch/dispatch-problems-bar.tsx`, optionally reuse overlap logic from `lib/jobs/fleet-locks.ts` + job windows query.

**Change:** Count events with `trucks.length === 0` or `crewCount === 0` among non-draft/denied; detect same vehicle on overlapping load windows (upcoming/ready jobs)—read-only warning with links to jobs. No blocking new actions here.

**Do not:** Email/SMS; auto-dispatch fixes; inventory conflict engine (activation already handles).

**Dependencies:** `UI-DISPATCH-READ`; fleet overlap may ship after sheet if query is heavy—keep v1 to unassigned only if needed.

**Done when:** Bar appears with seed data when truck missing; disappears when all today rows have truck + at least one crew.

**How to test (Jake):** Temporarily unassign fleet on a today job—bar shows count; reassign—bar clears.

---

### `UI-DISPATCH-WEEK` — Week context from existing calendar data

**Goal:** Optional week strip or toggle on dispatch page showing load-ins/outs for current week, reusing job date keys from `lib/jobs/calendar.ts` / dispatch window helpers—not a second calendar product.

**Why:** Managers asked for calendar context in mockups; month view on Jobs is too coarse for morning dispatch.

**Files:** `app/(tenant)/dashboard/dispatch/page.tsx`, new small `components/dispatch/dispatch-week-strip.tsx`, `lib/jobs/dispatch.ts`.

**Change:** Query same tables as `loadDispatch` but widen to 7-day window server-side; compact strip UI OR link “Open week view” prefilled to Jobs calendar—pick **one** minimal approach in PR. Default page stays today/tomorrow first.

**Do not:** Resource timeline rows per truck/crew (deferred); Google/Outlook sync.

**Dependencies:** `UI-DISPATCH-READ`.

**Done when:** User can see at-a-glance week load density without leaving Operations nav.

**How to test (Jake):** Seed week has multiple jobs; strip matches Jobs calendar counts for same days.

---

### `UI-DASHBOARD` — Home cards match dispatch

**Goal:** Dashboard dispatch teaser and needs-attention table use same stacked rows and tokens as dispatch page.

**Files:** `components/dashboard/dashboard-dispatch-card.tsx`, `needs-attention-card.tsx`, `app/(tenant)/dashboard/page.tsx`.

**Dependencies:** `UI-DISPATCH-READ`.

**Done when:** Home dispatch snippet looks like a excerpt of full Dispatch page.

**How to test (Jake):** Dashboard → Dispatch link; visual continuity.

---

### `UI-JOBS-LIST` — Jobs list and calendar chrome

**Goal:** Jobs list + calendar toggle use `PageHeader`, ink tokens, consistent `TwoLineCell`; optional client filter chip row (not a new page).

**Files:** `app/(tenant)/dashboard/jobs/page.tsx`, `jobs-list-table.tsx`, `jobs-month-calendar.tsx`, `jobs-view-toggle.tsx`.

**Do not:** Kanban board by status.

**Dependencies:** `UI-FOUNDATION`.

**How to test (Jake):** List \| Calendar toggle; client name readable; rejected jobs still collapsed.

---

### `UI-JOB-DETAIL-TABLES` — Job detail panels use shared tables

**Goal:** Inventory, crew, fleet sections on job detail use `DataTable` or shared row components with `TwoLineCell` and row actions menus—not one-off `<table className="text-sm">`.

**Files:** `app/(tenant)/dashboard/jobs/[id]/page.tsx`, `job-inventory-line-row.tsx`, `job-crew-panel.tsx`, fleet assign UI inline in page.

**Do not:** Change assignment rules or auto-ready logic.

**Dependencies:** `UI-FOUNDATION`.

**How to test (Jake):** Open ready job on NYDAC; edit loaded qty, crew remove, fleet unassign—same behavior, cleaner rows.

---

### `UI-NOTIFICATIONS` — Inbox readability

**Goal:** Notifications table matches dispatch density; kinds scannable.

**Files:** `components/notifications/notifications-inbox-table.tsx`, `app/(tenant)/dashboard/notifications/page.tsx`.

**Dependencies:** `UI-FOUNDATION`.

**How to test (Jake):** Pending draft + inventory request visible; reject history still collapsed.

---

### `UI-INVENTORY` — Inventory hub tables

**Goal:** Client items, equipment, fleet tabs share column logic (SKU+name stack, location secondary, photo thumb size).

**Files:** `components/client-inventory/items-table.tsx`, `org-inventory/items-table.tsx`, `fleet/vehicles-table.tsx`, `app/(tenant)/dashboard/inventory/page.tsx`.

**Do not:** Warehouse Tetris/visualizer; mandatory photos.

**How to test (Jake):** Switch tabs Client → Equipment → Fleet; receive panel still works on client tab.

---

### `UI-CLIENTS-TEAM` — Directory lists

**Goal:** Clients nested contacts + team members table use same row menu and typography.

**Files:** `components/clients/client-companies-list.tsx`, `components/team/team-members-table.tsx`, `team-member-row.tsx`.

**How to test (Jake):** Invite flow unchanged; ⋯ menus not clipped.

---

### `UI-AVAILABILITY` — Time off lists

**Goal:** Readable pending/approved lists; no new calendar UI.

**Files:** `components/settings/time-off-panel.tsx`, `app/(tenant)/dashboard/settings/time-off/page.tsx`.

**Do not:** Crew schedule timeline mockup.

**How to test (Jake):** Approve/deny pending request.

---

### `UI-QUOTES-INVOICES` — Commercial lists

**Goal:** Quotes, invoices, storage billing use `PageHeader` and consistent tables.

**Files:** `app/(tenant)/dashboard/quotes/page.tsx`, `invoices/page.tsx`, `invoices/storage/page.tsx`, `components/invoices/storage-billing-panel.tsx`.

**How to test (Jake):** Create draft invoice from job still linked from job detail—not changed here.

---

### `UI-REPORTS` — Reports tables

**Goal:** Out now / returning late and tabular sections use `DataTable` mobile cards where helpful.

**Files:** `components/reports/reports-dashboard.tsx`, `out-late-tables.tsx`.

**Do not:** Utilization heatmap product.

**How to test (Jake):** Reports match prior numbers; links to jobs work.

---

### `UI-MY-JOBS` — Crew-facing lists

**Goal:** My Jobs list + detail field views match manager scan patterns without exposing manager-only data.

**Files:** `my-jobs-list-table.tsx`, `app/(tenant)/dashboard/my-jobs/[id]/page.tsx`.

**How to test (Jake):** Log in as warehouse staff; upload POD still on assigned job.

---

### `UI-PORTAL` — Client portal lists

**Goal:** Portal jobs, inventory, quotes, invoices align with staff token system (white-label safe).

**Files:** `components/portal/portal-jobs-list-table.tsx`, `app/(tenant)/portal/inventory/page.tsx`, quotes/invoices pages.

**How to test (Jake):** Michaela portal—inventory CSV export still present.

---

### `UI-SETTINGS-HELP` — Settings + help/demo alignment

**Goal:** Settings hub pages use `PageHeader`; help mentions dispatch path; optional refresh of `components/demo/demo-screens.tsx` mocks to match new table style.

**Files:** `app/(tenant)/dashboard/settings/*`, `help/page.tsx`, `components/demo/demo-screens.tsx`.

**Do not:** Block demo launch on pixel-perfect mocks.

**How to test (Jake):** Settings → Commercial unchanged functionally.

---

## Cut or deferred (from dispatch UX mockups)

| Mockup idea | Reason |
|-------------|--------|
| Truck load / bay visualizer (Tetris, 3D) | Mandatory planning layer crews won’t use; photos + pull list already cover warehouse. |
| Live shift command room / dock countdown TV | Operations theater; high build cost, low daily use for small 3PLs. |
| Smart auto-dispatch simulator | Suggests replacing human dispatch judgment; conflicts with “strengthen what exists.” |
| Multi-stop route chaining + map route optimizer | Courier product; no GPS/route engine in v1 scope. |
| Map & route view as primary dispatch | Nice for sales demos; not morning list workflow; map APIs + maintenance. |
| Drag-and-drop assignment board | Heavy interaction model; sheet assign covers the same fix. |
| Job flow multi-step pipeline columns | Extra status choreography beyond draft/upcoming/ready/completed. |
| Driver chat / comms feed | In-app messaging explicitly out of scope (APP_CONTEXT). |
| Capacity / utilization heatmap | Reports already show utilization bars; heatmap is manager analytics, not crew UI. |
| Command-palette-only triage | Power-user niche; keep ⌘K search, don’t require keyboard training. |
| Venue & dock access matrix | Would need maintained venue DB; job requirements + locations cover essentials. |
| Client-grouped dispatch as separate page | Fold grouping into list filter (`UI-JOBS-LIST` / dispatch client line). |
| Yard supervisor tablet / driver phone bespoke apps | Mobile-friendly web + run sheet suffice; native shells deferred. |
| Board by status (Kanban) | Status already visible via badges; kanban is duplicate navigation. |
| Bulk auto-assign crew across many jobs | Risky without crew consent rules; manual assign per job/sheet is enough. |
| Equipment “rearrange like Tetris” helpers | Optional at most; never required for load-out. |
| RFID / barcode scan-out | ROADMAP P2c — separate large project, not UI polish. |
| Warehouse timeline per-person crew schedule | Crew schedule mockup; availability is approve/deny list, not Gantt. |

**Maybe later (only if a paying org asks):** read-only **truck week timeline** derived from existing fleet assignments (no new fields)—would be a separate part after dispatch parts ship, still no drag-drop.

---

## After parts ship

- Update this file’s part status in PR when Jake merges.
- Refresh `docs/how-logiparty-works.md` if dispatch workflow materially changes (sheet assign).
- Northline demo seed: ensure one “missing truck” morning scenario for dispatch screenshots.
- Keep [OPEN_TABS.md](OPEN_TABS.md) for non-UI security/sandbox work (e.g. SEC1, NLS1).

---

*Last updated: 2026-12-23 — initial strengthening plan (documentation only).*