# MASTER_PLAN — Product steps for coding agents

**Purpose:** Ordered, bite-sized work items Jake could hand to a cloud coding agent **one step at a time**. Each step was scoped for a single PR. This file is documentation only (historical spec + shipped record).

> **Shipped banner — 2026-12-16:** All **16** ranked steps below are on `main`. Merged PRs **#115–#132**; Postgres migrations **`0032`–`0039`** for the steps that needed schema (see table). Do not reopen these steps unless something regressed — track new work in `docs/internal/OPEN_TABS.md` and `docs/internal/ROADMAP.md`.

**Context:** Built from internal research (Dec 2026) on how small event-logistics shops run **receive → store → stage → deliver → strike → return → bill storage**. The platform now covers that loop end-to-end on top of jobs, inventory locks, fleet, crew, quotes/invoices, portal, and R2 — see `docs/how-logiparty-works.md`, `docs/how-it-works.md`, and `docs/SCHEMA.md`.

**Next plan (UI & ops clarity):** [APP_STRENGTHENING_PLAN.md](APP_STRENGTHENING_PLAN.md) — ordered parts to improve readability and dispatch workflow on top of the shipped 16 steps. This file stays the historical record for `WH-*` / `OPS-*` / `CREW-*` ranks.

**Read before coding any step:** `AGENTS.md` → `docs/internal/HOW_TO_BUILD.md` → `docs/internal/APP_CONTEXT.md` → `docs/SCHEMA.md` (update SCHEMA with any schema change).

**Stale internal docs (Dec 2026):** `docs/internal/ROADMAP.md` row **P2a** and `docs/internal/QUOTES_INVOICES_PLAN.md` “Still open” still list quote/invoice send email, tax UI, deposits, and revise flow as missing. **Code on `main` already has these** (verified Dec 16, 2026). Do not schedule “finish quote/invoice email” work. Those two files were corrected in the same PR that added this plan.

---

## How Jake should start an agent on one step

1. Open a new agent on this repo (or continue an existing one).
2. Paste: **“Implement step `{STEP_ID}` from `docs/internal/MASTER_PLAN.md` only. One step, one PR. Do not merge unless I say so.”**
3. Let the agent read the step section below plus linked code paths.
4. Expect: feature branch `lurk/<short-name>-22f5`, commits, push **once** when done, open PR, update `docs/internal/OPEN_TABS.md` or this file’s status note if the step is completed.
5. **One step per PR.** Do not bundle unrelated steps. Do not merge unless Jake explicitly asks.

---

## Ordered steps (ranked)

| Rank | ID | Summary | Status | PR | Migration |
|------|-----|---------|--------|-----|-----------|
| 1 | `WH-RECEIVE` | Inbound receiving log with photos (client inventory) | **Shipped** | #121 (re-landed after #116/#120) | `0032` |
| 2 | `WH-ITEM-PHOTO` | Catalog photo per client inventory item | **Shipped** | #122 | `0033` |
| 3 | `WH-LOCATION` | Warehouse location text on inventory items | **Shipped** | #124 | `0034` |
| 4 | `WH-RETURN` | Strike return check-in (returned / missing / damaged) | **Shipped** | #126 | `0035` |
| 5 | `WH-OUT-LATE` | “Out now” and “returning late” lists | **Shipped** | #129 | — |
| 6 | `JOB-REQ` | Job requirements checklist (COI, delivery type, venue notes) | **Shipped** | #128 | `0036` |
| 7 | `BILL-STORAGE` | Monthly storage invoices drafted for manager review | **Shipped** | #130 | `0037` |
| 8 | `BILL-HANDLING` | Optional handling/receiving fee lines from receiving activity | **Shipped** | #131 | `0038` |
| 9 | `DATA-IMPORT` | CSV import for client + org inventory catalogs | **Shipped** | #127 | — |
| 10 | `DATA-INVOICE-EXPORT` | CSV export of invoices and payments | **Shipped** | #115 | — |
| 11 | `PORTAL-INVENTORY-REPORT` | Client-downloadable inventory report (CSV) | **Shipped** | #125 | — |
| 12 | `OPS-DUPLICATE` | Duplicate job with new dates | **Shipped** | #119 | — |
| 13 | `OPS-PULL-LIST` | Printable warehouse pull/pack list per job | **Shipped** | #118 | — |
| 14 | `OPS-DISPATCH` | Today / tomorrow dispatch view | **Shipped** | #117 | — |
| 15 | `CREW-HOURS` | Actual hours on crew assignments | **Shipped** | #132 | `0039` |
| 16 | `CREW-UPLOAD` | Crew can upload proof-of-delivery / damage photos | **Shipped** | #123 | — |

---

### `WH-RECEIVE` — Inbound receiving log with photos

**Status:** Shipped — PR #121, migration `0032_client_inventory_receiving.sql`.

**Goal:** Record each inbound receipt of client-owned inventory (carrier, pieces, condition, who received, optional weight) with one or more photos; increase stored quantity from that receipt.

**Why it matters:** Every researched warehouse shop names explicit receiving/logging as the trust-building step before storage and staging.

**Already exists (verified):**
- `client_inventory_items` with `total_quantity` (`lib/db/schema.ts`).
- Client inventory staff UI and portal visibility (`app/(tenant)/dashboard/client-inventory/`, portal inventory).
- R2 upload pipeline for job documents (`lib/actions/documents.ts`, `lib/storage/`).
- Inventory quantity changes today go through manager-approved portal requests or direct manager edits — no inbound **event** history.

**What to build:**
- New org-scoped table(s) for receiving events (client company, item or new SKU line, qty, metadata, optional weight, receiver user, timestamps).
- Link photos: either reuse `documents` with a new association type or a dedicated `receiving_photos` table + R2 keys (follow existing R2 patterns; keys not URLs in DB).
- Staff UI: “Receive” flow from Client inventory (per client company): pick existing SKU or propose add, enter receipt fields, upload 1–3 photos, confirm → bump `total_quantity` and write `activity_logs`.
- Portal: read-only list of recent receipts for that client’s items (optional in v1 if timeboxed — prefer portal visibility).

**Done looks like:**
- Manager can receive 10 units with photos; quantity increases; activity log entry; client sees receipt in portal (if in scope).
- RLS on all new rows via `org_id`.
- `docs/SCHEMA.md` updated; migration SQL numbered next in `lib/db/migrations/`.

**Dependencies:** None.

**Do not:**
- Build full TMS, carrier API integrations, or barcode scanning.
- Auto-email clients on every receipt (nice later; not required for done).
- Edit `thirdpartylogistics/`.

---

### `WH-ITEM-PHOTO` — Catalog photo per client inventory item

**Status:** Shipped — PR #122, migration `0033_client_inventory_item_photo.sql`.

**Goal:** One primary photo per `client_inventory_items` row so warehouse and clients recognize the SKU in lists and portal.

**Why it matters:** Competitors and leads describe photo-based catalogs; improves portal sell story.

**Already exists:**
- R2 uploads for job documents.
- Client inventory CRUD (`lib/actions/client-inventory.ts`, dashboard + portal tables).

**What to build:**
- Nullable `photo_storage_key` (or small `client_item_photos` table if you prefer versioning — keep v1 to **one** photo per item).
- Upload/replace/remove on staff Client inventory UI; show thumbnail in staff + portal inventory tables.
- Signed URL helper reuse from document flow.

**Done looks like:**
- Photo upload works on dev tenant; portal shows thumbnail; no public permanent URLs stored in Postgres.

**Dependencies:** None (can ship before or after `WH-RECEIVE`; ranked after receiving because receiving photos prove the pipeline).

**Do not:**
- Require photos on every item.
- Build a full DAM or multiple angles per item in v1.

---

### `WH-LOCATION` — Warehouse location on inventory items

**Status:** Shipped — PR #124, migration `0034_inventory_warehouse_location.sql`.

**Goal:** Free-text location per catalog line (client and org inventory), e.g. `LIC · Rack B3`.

**Why it matters:** Finding material is daily pain; full multi-warehouse (ROADMAP P2e / DECISIONS D19) is deferred — one text field is enough for year-one shops.

**Already exists:**
- `client_inventory_items` and `inventory_items` without location columns.
- DECISIONS D19 defers rack-level schema until asked — this step is the **minimal** ask.

**What to build:**
- Migration: `warehouse_location text` nullable on both item tables (or only client first if you need to split — prefer **both** for parity).
- Staff inventory tabs: view/edit location inline or in edit form.
- Portal: read-only location on client items.
- Optional: include location on reports/export after `PORTAL-INVENTORY-REPORT` — not required here.

**Done looks like:**
- Location saved per item, tenant-scoped, appears in UI and survives seed/migrate.

**Dependencies:** None.

**Do not:**
- Build bin transfers, multi-facility enums, or map UI.
- Block jobs on missing location.

---

### `WH-RETURN` — Strike return check-in

**Status:** Shipped — PR #126, migration `0035_job_inventory_return_checkin.sql`.

**Goal:** At load-out / job completion, record per inventory line how many units **returned**, **missing**, or **damaged**, with optional note and photo; feed missing/damaged into invoice lines.

**Why it matters:** Closes the loop opened by `quantity_loaded`; researched shops emphasize strike closeout and claims.

**Already exists:**
- `job_inventory_lines.quantity_assigned` and `quantity_loaded` only — no return columns (`lib/db/schema.ts`).
- `commercial_line_kind` includes `damage_loss` (`schema` enum).
- Invoices can be created from jobs with manual line items (`lib/actions/invoices.ts`).

**What to build:**
- Return check-in UI on job detail (manager): per line counts that reconcile to loaded qty (returned + missing + damaged = loaded, or explicit partial rules documented in UI).
- Optional photo per damaged line (R2).
- Server action persists return state (new columns and/or `job_return_lines` table — pick simplest model; update SCHEMA).
- One-click or guided “Add damage/missing lines to draft invoice” using `damage_loss` kind.

**Done looks like:**
- Completing check-in on a ready job stores return data; manager can spawn draft invoice lines from missing/damaged.
- Activity log entries.

**Dependencies:** Jobs with `quantity_loaded` > 0 (existing behavior).

**Do not:**
- Change inventory lock rules without reading `docs/how-it-works.md`.
- Implement consumable depletion or per-serial tracking.

---

### `WH-OUT-LATE` — Out now & returning late

**Status:** Shipped — PR #129 (app/query only).

**Goal:** Staff view listing client/org items still “out” on jobs past load-out window, and items marked missing / not checked in after expected return.

**Why it matters:** Answers “what’s still on a truck?” without spreadsheets.

**Already exists:**
- Job windows (`load_in_*`, `load_out_*` on `jobs`).
- Statuses `upcoming` / `ready` / `completed` and inventory locks until `load_out_end`.
- `loadReports` includes `upcomingLoadEvents` but not out/late inventory (`lib/actions/reports.ts`).

**What to build:**
- Query layer: items on jobs where `now > load_out_end` (or job still `ready` past window) and return check-in incomplete — exact rules documented in code comments and step PR.
- Dashboard page or Reports subsection: two short tables — **Out now**, **Returning late** (missing / overdue return).
- Links into job detail.

**Done looks like:**
- Northline/seed data shows sensible rows after `WH-RETURN` test scenario; empty state when nothing late.

**Dependencies:** **`WH-RETURN`** (define “checked in” vs open).

**Do not:**
- GPS or live map.
- Notifications/SMS for late items in this step.

---

### `JOB-REQ` — Job requirements checklist

**Status:** Shipped — PR #128, migration `0036_job_requirements.sql`.

**Goal:** Structured optional fields on a job for compliance and show-site logistics: COI required/received, delivery type (venue vs advance warehouse vs marshaling yard), dock/elevator/move-in notes, booth or room number.

**Why it matters:** Researched leads repeatedly list COI, advance warehouse vs direct-to-show, and dock constraints; today this is buried in free-text `notes` or location addresses.

**Already exists:**
- `jobs` summary fields, `job_locations` (label + address), job documents for COI PDFs.
- Job detail single-page layout (`app/(tenant)/dashboard/jobs/[id]/page.tsx`).

**What to build:**
- Schema addition: compact checklist columns on `jobs` and/or `job_requirements` 1:1 table (prefer columns if <10 fields).
- Staff job detail section “Requirements” (view/edit pattern like other sections).
- Portal: read-only display on job detail for client-visible subset.
- Optional: link “COI received” to existing document upload — checkbox + hint, not auto-detect.

**Done looks like:**
- Manager can set delivery type and booth #; client sees non-internal fields; migration + SCHEMA updated.

**Dependencies:** None.

**Do not:**
- Build full show-management (exhibitor lists, union calculators).
- Require all fields on every job.

---

### `BILL-STORAGE` — Monthly storage billing (draft for review)

**Status:** Shipped — PR #130, migration `0037_monthly_storage_billing.sql`.

**Goal:** Per client company, configure a storage charge (flat monthly and/or per-unit rate) and generate **draft** invoices on a schedule or on demand for manager review — never auto-send.

**Why it matters:** Storage between shows is recurring revenue; today invoices are job-centric only.

**Already exists:**
- Invoices, line items, commercial settings (`/dashboard/settings/commercial`), send invoice emails on send (`emailInvoiceSent`).
- No storage rate or recurring invoice generator in schema.

**What to build:**
- `client_company` or org-level storage rate settings (document in SCHEMA).
- Billing run: compute month, create `draft` invoice with `fee` lines, idempotent per client+month.
- Staff UI: Storage billing page — preview candidates, generate drafts, link to invoice editor.
- Respect RLS; log activity.

**Done looks like:**
- Manager generates January storage draft for a client; edits; sends manually via existing send flow.

**Dependencies:** Client inventory quantities exist (for per-unit rates).

**Do not:**
- Auto-charge Stripe or auto-send email.
- Prorate complex tiering in v1 — keep one rate model documented in PR.

---

### `BILL-HANDLING` — Handling / receiving fees

**Status:** Shipped — PR #131, migration `0038_handling_receiving_fees.sql`.

**Goal:** Optional fee lines tied to receiving events (`WH-RECEIVE`) — e.g. per-receipt handling charge — added to a **draft** invoice.

**Why it matters:** 3PLs bill receiving/handling separately from storage; connects warehouse work to revenue.

**Already exists:**
- Receiving events (after `WH-RECEIVE`).
- Invoice `fee` line kind.

**What to build:**
- Org or rate-card default handling fee (flat per receipt or per piece).
- UI: from receiving log or monthly billing review, “Add handling to invoice” → draft line.
- Avoid double-billing same receipt.

**Done looks like:**
- Receipt generates optional draft fee line; manager can remove before send.

**Dependencies:** **`WH-RECEIVE`**, **`BILL-STORAGE`** optional (can attach to any draft invoice).

**Do not:**
- Full 3PL WMS billing engine.

---

### `DATA-IMPORT` — CSV inventory import

**Status:** Shipped — PR #127.

**Goal:** Import client inventory and org equipment catalogs from CSV (SKU, name, description, qty, optional location after `WH-LOCATION`).

**Why it matters:** Onboarding from spreadsheets is the main setup objection for small shops.

**Already exists:**
- Manual create/edit UI; SKU normalize (`lib/inventory/sku.ts`).
- ROADMAP P2g mentions CSV — reports export only today (`app/api/reports/export/route.ts` exports jobs/crew/SKU stats, not catalogs).

**What to build:**
- Upload CSV server action; validate rows; preview errors; insert or update by SKU per client company or org catalog.
- Manager-only; activity log summary.

**Done looks like:**
- 100-row CSV imports with clear error report; duplicates handled per documented rule (skip vs update).

**Dependencies:** **`WH-LOCATION`** optional (extra column if shipped).

**Do not:**
- Import jobs, crew, or historical invoices in this step.
- Run imports without org context / RLS.

---

### `DATA-INVOICE-EXPORT` — Invoice & payment CSV export

**Status:** Shipped — PR #115.

**Goal:** Download CSV of invoices and payments in a date range for bookkeepers (QuickBooks **import**-friendly columns — not live OAuth).

**Why it matters:** Finance wants export before any accounting sync (P2b deferred).

**Already exists:**
- `exportReportsCsv` for operational reports only (`lib/actions/reports.ts`).
- Full invoice/payment tables.

**What to build:**
- New export action + `/api/...` or extend reports with tab; columns: invoice number, client, dates, status, line totals, tax, payments, method.
- Manager-only.

**Done looks like:**
- CSV opens in Excel/Sheets; matches sent/paid invoices in UI for sample range.

**Dependencies:** None.

**Do not:**
- Build QuickBooks/Xero OAuth (see Later).

---

### `PORTAL-INVENTORY-REPORT` — Client inventory report download

**Status:** Shipped — PR #125 (CSV export).

**Goal:** Portal users download CSV or PDF of their stored items: SKU, name, qty, location, photo link/thumbnail reference.

**Why it matters:** Clients ask “what do you have of ours?” — self-serve reduces email.

**Already exists:**
- Portal inventory list (`app/(tenant)/portal/inventory/`).
- PDF generation for commercial docs (`lib/pdf/commercial-pdf.ts`) — pattern to reuse or simple CSV first.

**What to build:**
- Portal button “Download inventory report”; server generates CSV (minimum) and optionally PDF if cheap.
- Respect `client_company` scope.

**Done looks like:**
- Client POC downloads report matching portal table including location/photo after prior steps.

**Dependencies:** **`WH-ITEM-PHOTO`** and **`WH-LOCATION`** recommended for a complete report.

**Do not:**
- Expose other clients’ SKUs or org-owned equipment.

---

### `OPS-DUPLICATE` — Duplicate job

**Status:** Shipped — PR #119.

**Goal:** Copy an existing job’s client, locations, inventory lines, fleet, crew roles (not assignments?), windows template → new **draft** or **upcoming** job with new dates.

**Why it matters:** Event shops repeat similar setups; no `duplicate` action exists in codebase (Dec 2026).

**Already exists:**
- Job create + detail editors; seed rich jobs (`lib/db/seed.ts`).
- Recurring jobs explicitly out of scope (APP_CONTEXT) — this is **manual** duplicate only.

**What to build:**
- Server action `duplicateJob` copying allowed relations; clear status to `draft`; reset quantities loaded/returned; manager confirms dates in modal.
- UI entry on job detail header.

**Done looks like:**
- Duplicating a completed job yields editable draft with same lines; locks not inherited incorrectly.

**Dependencies:** None.

**Do not:**
- Implement recurring schedules or templates library.

---

### `OPS-PULL-LIST` — Printable pull / pack list

**Status:** Shipped — PR #118.

**Goal:** Warehouse-focused printable page per job: SKUs sorted for pulling, qty assigned, checkbox column, optional location (after `WH-LOCATION`).

**Why it matters:** Different from the existing run sheet (`components/jobs/job-run-sheet.tsx`, `/dashboard/jobs/[id]/print`) which is crew/ops summary — warehouse wants pick list.

**Already exists:**
- Run sheet print route and `getJobRunSheet`.
- Job inventory lines with assigned qty.

**What to build:**
- New print view or toggle on print route: “Pull list” layout; sort by location then SKU.
- Print CSS similar to run sheet.

**Done looks like:**
- Manager prints pull list; matches job inventory assigned quantities.

**Dependencies:** **`WH-LOCATION`** optional but valuable for sort.

**Do not:**
- Barcode scan-out (P2c).

---

### `OPS-DISPATCH` — Today / tomorrow dispatch view

**Status:** Shipped — PR #117.

**Goal:** Single staff page: today’s and tomorrow’s load-ins, load-outs, and key job metadata (client, venue/address, truck, crew count).

**Why it matters:** Morning dispatch ritual; month calendar exists (`jobs-month-calendar.tsx`) but not a dense **daily** list.

**Already exists:**
- `loadReports` → `upcomingLoadEvents` subset.
- Jobs list filters; calendar view `?view=calendar`.

**What to build:**
- `/dashboard/dispatch` or dashboard home section: filter `load_in_start` / `load_out_start` in America/New_York business window (`lib/time/zone.ts`).
- Rows link to job detail; show fleet + assignment summary.

**Done looks like:**
- Seed jobs appear on correct calendar days in dispatch view.

**Dependencies:** None.

**Do not:**
- Route optimization or GPS.

---

### `CREW-HOURS` — Actual crew hours

**Status:** Shipped — PR #132, migration `0039_job_assignment_actual_hours.sql`.

**Goal:** Capture **actual** hours per `job_assignments` row (typed decimal or start/stop) for billing and future margin views.

**Why it matters:** Labor is often sold hourly; quotes support hourly rate cards but assignments have no hours fields (verified `job_assignments` schema).

**Already exists:**
- Crew assignments with phase/role (`lib/actions/job-crew.ts`).
- Invoice labor lines and rate cards with `hour` unit.

**What to build:**
- Migration: `actual_hours` numeric nullable on `job_assignments` (or small time entry table).
- Staff: edit on job crew section; optional pre-fill invoice labor lines from summed hours on invoice create from job.

**Done looks like:**
- Manager enters 6.5 hours for LoadIn laborer; draft invoice can pull labor line suggestion.

**Dependencies:** None.

**Do not:**
- Full payroll/compliance timeclock; crew self-edit without policy unless specified.

---

### `CREW-UPLOAD` — Crew photo uploads (POD / damage)

**Status:** Shipped — PR #123.

**Goal:** Allow **staff** (crew) to upload job photos — proof of delivery, site damage — without manager proxy.

**Why it matters:** Field capture; today `canUploadDocuments` allows managers and clients only (`lib/auth/permissions.ts`; integration test in `scripts/integration-tests.ts`).

**Already exists:**
- `uploadJobDocument` with `uploaderRole` manager|client.
- Job documents UI on job detail and portal.

**What to build:**
- Extend permission: staff assigned to the job may upload (and delete own within window if desired).
- Optional: document `kind` or tag `pod` / `damage` for filtering.
- My Jobs detail upload affordance mobile-friendly.

**Done looks like:**
- Assigned staff uploads POD image; manager and client see it on job documents; unassigned staff forbidden.

**Dependencies:** None (pairs logically with return/damage flows but can ship independently).

**Do not:**
- Grant staff delete on manager/client uploads.
- Build offline PWA (P2h).

---

## Later / skip for now

| Topic | Why skip for now |
|-------|------------------|
| **Live GPS / trailer tracking** | Courier-style feature; high upkeep; small leads use phones/maps already. |
| **RFID / barcodes / serial scan-out (P2c)** | Large shops that care often have WMS; photos + location cover more pain per effort. |
| **SMS / push (P2i)** | Vendor cost and compliance; email on assign/send already works. |
| **QuickBooks / Xero OAuth (P2b)** | CSV export (`DATA-INVOICE-EXPORT`) covers bookkeepers with less maintenance. |
| **E-sign (P2j)** | Enterprise procurement; typed portal approve is enough for v1 pilots. |
| **Public API + webhooks (P2q)** | No integrator demand at current scale (~handful of orgs). |
| **Self-serve signup (P2f)** | Invite-only + hands-on onboarding is intentional (APP_CONTEXT). |
| **Full multi-warehouse / transfers (P2e)** | Use `WH-LOCATION` text until a paying org outgrows one building. |
| **AI assistants / “intelligence”** | Off-strategy; adds ops burden without closing warehouse loop. |
| **Consumable depletion / kitting BOM** | Niche; catalog qty model is rental/return focused. |
| **Quote/invoice send email** | **Already shipped** — do not reopen unless broken. |

---

## Verified platform facts (do not re-plan as gaps)

Use these when scoping steps; re-verify on `main` if months pass.

| Area | Status on `main` (Dec 16, 2026) |
|------|----------------------------------|
| Send quote emails client users | `sendQuote` → `emailQuoteSent` (`lib/actions/quotes.ts`, `lib/commercial/email-events.ts`) |
| Send invoice emails | `emailInvoiceSent` (`lib/actions/invoices.ts`) |
| Revise quote | `reviseQuote` + UI on quote detail |
| Tax rate, label, tax ID UI | `/dashboard/settings/commercial` |
| Quote deposit amount | `quotes.deposit_cents` + edit form |
| Approve/deny portal job request emails | `notifyClientCompanyUsers` in `lib/actions/jobs.ts` |
| Crew assignment email | `notifyUser` in `lib/actions/job-crew.ts` |
| Staff upload job documents (assigned to job) | Shipped — `canUploadJobDocuments` + field upload on My Jobs (`CREW-UPLOAD`, PR #123) |
| Inbound receiving + R2 receipt photos | Shipped — `client_inventory_receipts` + `client_inventory_receipt_photos` (PR #121, `0032`) |
| Item catalog photo | Shipped — `client_inventory_items.photo_storage_key` (PR #122, `0033`) |
| Warehouse location on catalogs | Shipped — `warehouse_location` on client + org items (PR #124, `0034`) |
| Strike return check-in + damage/missing billing | Shipped — return columns on `job_inventory_lines` (PR #126, `0035`) |
| Out now / returning late reports | Shipped — Reports page (PR #129) |
| Job requirements checklist | Shipped — COI, delivery type, booth/room, venue logistics on `jobs` (PR #128, `0036`) |
| Monthly storage + handling fees (draft invoices) | Shipped — `/dashboard/invoices/storage` (PR #130–#131, `0037`–`0038`) |
| CSV catalog import | Shipped — client + equipment tabs (PR #127) |
| Invoice & payment CSV export | Shipped — `/api/invoices/export` (PR #115) |
| Portal inventory CSV report | Shipped — `/api/portal/inventory/export` (PR #125) |
| Duplicate job / pull list / dispatch | Shipped — PRs #119, #118, #117 |
| Actual crew hours + labor invoice suggestions | Shipped — `job_assignments.actual_hours` (PR #132, `0039`) |

---

## After steps ship

All 16 ranked steps shipped **2026-12-16**. For new work:

- Track follow-ups in `docs/internal/OPEN_TABS.md` and `docs/internal/ROADMAP.md` (not as new MASTER_PLAN ranks unless Jake reopens this file).
- Update `docs/DECISIONS.md` when behavior choices are non-obvious.
- Refresh Northline demo seed when a feature needs a public demo story (`receive → job → return → storage invoice`).
- Keep `docs/how-logiparty-works.md` and `README.md` aligned when major capabilities change.

---

*Last updated: 2026-12-16 — all 16 ranked steps shipped to `main` (PRs #115–#132; migrations `0032`–`0039`).*