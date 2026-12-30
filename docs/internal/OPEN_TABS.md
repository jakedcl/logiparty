# OPEN_TABS.md — Active work queue

**Purpose:** Single source of truth for what's open, blocked, and done.  
Update this when you finish or start an item. Pick **one** active item before starting a new one.

*Last updated: 2026-12-30 (pre-launch gap list).*

---

## Product master plan (multi-step — one agent step per PR)

**[MASTER_PLAN.md](MASTER_PLAN.md)** — **shipped** ranked warehouse → billing → daily ops steps (`WH-RECEIVE` … `CREW-UPLOAD`). Historical record only unless something regressed.

**[APP_STRENGTHENING_PLAN.md](APP_STRENGTHENING_PLAN.md)** — **active** UI and ops clarity parts (`UI-FOUNDATION`, `UI-DISPATCH-*`, …) to strengthen the existing app without new feature sprawl. One part, one PR. Not the same queue as **Active** below unless Jake promotes a part here.

---

## Active (pick ONE — do not start the next until checked off)

| ID | Task | Owner | Notes |
|----|------|-------|-------|
| **LAUNCH2** | Second round before the first paying customer | Jake | See the list below. |


SEC1 (tenant-action boundaries) is on `main` since `5d08732`.

### LAUNCH2, in order

1. Upload photos and documents straight from the browser to R2. Vercel limits a request to 4.5 MB, so larger phone photos fail today.
2. Accepting an invite replaces a person's existing roles. A client invite sent to an admin removes their admin access, even if they are the last admin.
3. Void an invoice, add a discount line, record a refund. Needed before Stripe goes live.
4. Block deleting, completing or rescheduling a job while its goods are out.
5. Let clients edit a job request that is still a draft.
6. Per-workspace time zone.
7. Refresh the privacy policy and terms.
8. Small ones: the last-admin check and time-off reviews can race; a removed person's pending time-off requests stay listed; password reset has no per-IP limit; customer data can appear in database errors in the Vercel logs.

---

## Northline private sandbox (NLS1)

Start with one private workspace for Jake and his agents. See the [sandbox handoff](NORTHLINE_SANDBOX_HANDOFF.md) for checkpoint status, deployment verification, and ownership of follow-on work.

| ID | Scope | Dependency |
| --- | --- | --- |
| NLS1-1 | Anchor the Northline fixture’s job, quote, and invoice dates to one reference. | Implemented in draft PR #105 |
| NLS1-2 | Route a dedicated deployment to Northline on its own host. Verify protected hosting, isolated seed data, and regular Northline sign-in. Define room identity, its starting fixtures, operator access, and persisted simulated day before building controls. | NLS1-1 |
| NLS1-3 | Add the date control and wire the dashboard, calendar, and reservation checks to one server-supplied instant. Use New York calendar days and preserve writes when changing the date. | NLS1-2 |
| NLS1-4 | Add the toolbar and scoped role switching across dashboard and portal. Reuse regular persona sessions. Keep operator access separate from the selected persona. | NLS1-2 |
| NLS1-5 | Reset only the sandbox workspace and its clock, then verify the four-role workflow is repeatable. | NLS1-2 for reset, NLS1-3 and NLS1-4 for the full browser walkthrough |

Use one Git branch and worktree per coding agent after NLS1-2. Keep shared schema, authorization contracts, final toolbar composition, and the end-to-end walkthrough under one integration owner. Date and reset actions should check the same workspace authorization. Date changes preserve edits. Reset restores the fixture and starting date.

NLS1-1 interprets fixture scheduling hours and date offsets in New York, using the same time-zone helpers as the application. The later workspace clock controls how the application evaluates and displays dates. Replay applies to a clean fixture load. Existing database-generated metadata timestamps keep their current behavior.

---

## Future / backlog (do not start unless Jake asks)

| ID | Task | Notes |
|----|------|-------|
| **A18b** | Warehouses / item locations (optional) | Deferred — nice detail, not required. No schema/filter until Jake asks. |

---

## Blocked / waiting

| ID | Task | Blocked by |
|----|------|------------|
| A1 | Jake tests job flow locally | Existing manual QA remains pending: `npx tsx scripts/golden-path-walk.ts` plus a production click-through after the security preview is verified. |
| B1 | Prod smoke test + logo on login | Login + logo OK. Dashboard 500 fixed (env was on Neon `vercel-dev`). Remaining: full smoke after login |
| B2 | First real paying customer | Jake tested app + A3 homepage live |
| B4 | M6 (Stripe, self-serve signup, custom domains) | **Stripe scaffold done** (keys TBD). Remaining: Jake adds Stripe keys + webhook; self-serve signup + custom domains still later. Neon `main` + `vercel-dev` both have `0019`–`0022`. **2026-08-20:** Production `DATABASE_URL` was wrongly on `vercel-dev`; corrected to `main` pooler (the pooler host) to match `DATABASE_URL_UNPOOLED`. |

---

## Done (reference — don't reopen unless broken)

- [x] M0–M5 MVP built and merged
- [x] R2 file uploads (the R2 bucket)
- [x] Domain `logiparty.com` on Vercel
- [x] Wildcard `*.logiparty.com`
- [x] Login subdomain fix (middleware `x-org-slug`)
- [x] Seed tenants: **`nydac`** · **`test`** (Acme) · **`axis`** (Axis Global Staging). Neon **dev** triple-seeded; prod **main** still old until Jake asks
- [x] Scripts: `db:reset-seed`, `db:relink-admin`, `golden-path-walk`, `r2-morgan-smoke`
- [x] Tools catalog deprecated → **Our inventory** (Option A)
- [x] Cloudflare MCP connected
- [x] **A2** Fix Vercel Production env + login redirect loop — Jake confirmed login works on prod (`test.logiparty.com`, 2026-08-20). Env checklist + `secureCookie: true` for `__Secure-authjs.session-token` in middleware.
- [x] **A5** Neon `dev` branch — local `.env.local` `DATABASE_URL` → pooled `dev`; Vercel Production stays on Neon `main`. Fork had schema + seed data; no reset of `main`. Only run `db:reset-seed` against `dev`.
- [x] Removed **`demo`** org from seed (and Devon / `admin@demo.test`). Seed creates **`nydac` + `test` + `axis`**. Reset still cleans legacy `demo` / acme + orphaned users.
- [x] **A3** Marketing / leads homepage at apex `logiparty.com` — invite-only “Request access” form → `marketing_leads` (+ optional Resend notify). Tenant `{slug}.logiparty.com` unchanged. Follow-up: **A4** unknown subdomain → homepage.
- [x] **A3b** Marketing homepage polish (2026-08-25) — problem → product → how it works → request; brand-first hero; enterprise-calm CSS (no fake logos). Files: `components/marketing/*`, `app/globals.css` marketing block, `app/page.tsx` metadata.
- [x] **A3c** Apex `/privacy` + `/terms` — soft-pilot policy (accounts, leads, jobs/inventory; NextAuth JWT; Vercel/Neon; hello@logiparty.com); footer links; public in middleware. PR #43.
- [x] **A4** Unknown subdomain → apex homepage — middleware checks `organizations.slug` via Neon HTTP; missing org → redirect to `https://logiparty.com` / `http://localhost:3000`. Known tenants + apex/www unchanged.
- [x] **A6** Client inventory UI polish — dense items table (SKU/Name/Description/Qty/Actions); inline qty + description edit; SKU/name read-only after create; soft SKU normalize (trim, uppercase, `A-Z0-9_-`); “+ Add item” collapsed at bottom. Files: `app/dashboard/client-inventory/page.tsx`, `components/client-inventory/*`, `lib/inventory/sku.ts`, `lib/actions/client-inventory.ts`.
- [x] **A7** Dashboard UI consistency — same A6 list-first / create-last pattern on: **Our inventory**, **Fleet**, **Jobs**, **Team**, **Clients**, **Availability**, **Activity**. Soft SKU normalize on Our inventory. Job detail / portal / marketing unchanged.
- [x] **A8** Dev role / persona switcher — Option A quick-login via `signIn("credentials")`; gate `ALLOW_DEV_ROLE_SWITCH=true` + hard deny when `VERCEL_ENV=production`; floating Dev panel; always show name+role in dashboard/portal headers. Personas **keyed by host org slug** (nydac / test / axis casts). Do **not** enable on Vercel Production.
- [x] **A9** Seed cast → Jake’s old company (Ed/Mike/Don/Paul/Tom/Rob/Jerome + Michaela/Dom @ Red Bull) on **nydac**; playground cast on **test**. Local Neon **dev** re-seeded; prod Neon **main** still old cast until intentional re-seed.
- [x] **A10** Dual-tenant seed + NYDAC logo — `nydac` uses `/seed/nydac-logo.svg` (navy); `test` keeps orange TEST badge. Emails globally unique across orgs.
- [x] **F1** Third seed tenant — **`axis`** · Axis Global Staging · logo `/seed/axis-logo.svg` (teal) · client Volt Energy · cast `@axis.test` / `@volt.test`. Dev persona switcher host-scoped for all three. Neon **dev** reset-seeded; prod **main** untouched.
- [x] **A11** View-then-edit detail UIs — default read-only labels/values; **Edit** → form + Save/Cancel. Shared `components/ui/view-edit.tsx`. Applied: job **Summary**, **Locations**, **Inventory** qty; org **settings**; **Team** roles/tags. Fleet/Crew stay list+Remove; assigns/uploads behind collapsed **+ Add**. Portal job detail already read-only. Create/new stays form-like.
- [x] **A11b** Job detail tabs + density — `?tab=` switches **one** panel (was hash-link dump of all sections). Dense tables/rows for locations/inventory/fleet/crew/docs; Remove behind ⋯; status chip in header; soft panel fade. Files: `app/dashboard/jobs/[id]/page.tsx`, `components/jobs/*`, `components/ui/view-edit.tsx`.
- [x] **Job detail single page** (2026-09-13) — dropped `?tab=` panels. All sections on one page in a 2-col grid (Summary|Locations, Inventory|Fleet, Crew|Documents). Same dense lists + collapsed + Add. Header keeps name/status/client.
- [x] **New job form** (2026-09-13) — create includes load-in/out windows, POC, job lead, notes (same summary fields as job detail). Locations / inventory / fleet / crew / docs still on the job after create.
- [x] **New job modal** (2026-09-13) — `+ New job` in Jobs header (and dashboard `?new=1`) opens a dialog; no create form at the bottom of the list.
- [x] **B4 partial** Stripe billing scaffold (optional, no keys required) — Checkout + portal + webhook + Settings Billing; soft `billing_status`; keys TBD.
- [x] **Nav shell** Staff dashboard — left sidebar + mobile drawer (`DashboardShell`); portal unchanged; run-sheet location bullets → `ul`.
- [x] **NYDAC rich seed** — `seedNydacRich()` in `lib/db/seed.ts`: Monster Energy + Gotham Glow clients, fat catalogs, 5 fleet, 6 jobs across draft/upcoming/ready/completed with locations/crew/fleet/qty_loaded + activity. Crew spread: Tom/Rob/Paul/Jerome each on 5 jobs; Mike/Don lead multiple; ready jobs full LI+LO. Neon **dev** only.
- [x] **Staff nav UX** — Primary: Dashboard, Jobs / My Jobs, **Notifications**, **Inventory** (Client/Equipment/Fleet tabs), Team, Clients, **Settings**. Moved **Availability → Settings / Time off**, **Activity → Settings / Activity**. Old `/dashboard/availability` + `/dashboard/activity` redirect. Notifications = manager draft requests (Accept/Deny) + staff assignment notices. Portal unchanged.
- [x] **Account menu** — Click name+role in dashboard/portal top bar → **My Profile** + **Sign out** only. Settings hub lists **My Profile** above Time off. Profile: edit first/last name; email read-only; change password if `password_hash` set. Paths: `/dashboard/settings/profile`, `/portal/profile` (`/dashboard/profile` redirects to settings). Sidebar/drawer brand: logo stacked above org name.
- [x] **Manager deny portal draft** — New job status `denied` (migration `0020`). Managers Accept / Deny on job detail + Notifications; client portal shows denied (not stuck pending). D5b. Neon **dev** migrated; seed example Monster Rooftop Soft Ask.
- [x] **A12** Crew job assignments — **Decision:** no separate accept/deny workflow. Managers add crew to jobs; assigned staff appear on **My Jobs** automatically; crew can **remove themselves** from a slot (managers notified). Distinct from portal draft accept/deny and from manager assignment edits.
- [x] **B3** Resend transactional email — Domain **`mail.logiparty.com`** verified in Resend; **`EMAIL_FROM`** + **`RESEND_API_KEY`** set on Vercel Production. **Needs live send test** (prod invite or lead notify) to close the loop.
- [x] **Clients tab contacts** — `/dashboard/clients` lists each company with a dense Name/Email/Title table of `client_users` (seed Michaela POC + Dom Rep under Red Bull on nydac). Invite contact + Add company stays collapsed create-last; invite flow unchanged.
- [x] **Portal jobs list-first** — `/portal/jobs` matches A6/A7: dense Your jobs table (name/date/status chips/View) first; **+ New request** collapsed at bottom; subtitle tracks status first. Draft accept/deny copy unchanged. Auth/company scope untouched.
- [x] **A13** Portal inventory **requests** v1 — clients request add / qty change / remove with reason; managers Approve (apply to `client_inventory_items`) or Deny (+ optional note). Table `client_inventory_requests` + migration `0021`. Portal `/portal/inventory` list-first + collapsed + Request new item + Your requests. Staff: Notifications + Client inventory pending panel. Seed: 2 Red Bull pending samples (cooler qty + umbrella add). Neon **dev** migrated + seeded.
- [x] **A13b** Portal inventory request UX — row **⋯** menu (Change quantity / Remove from storage) → dedicated `/portal/inventory/requests/new?type=…&itemId=…` form page; + Request new item → same page `type=add`. No inline stacked forms. Your requests list kept.
- [x] **Portal jobs date sort** — `/portal/jobs` ordered by `job_start` desc (then `created_at`); was `created_at` only so Date column looked jumbled. Inventory requests already newest-first by `created_at`.
- [x] **A14** Client → tenant general notes v1 — portal `/portal/notes` (list newest-first + collapsed compose); table `client_notes` + migration `0022`; managers see unread in Notifications + Mark read; one-way (D18). Seed: Red Bull Michaela unread sample. Neon **dev** migrated + seedable.
- [x] **A15** Staff `/dashboard` home — role-aware welcome (first name + org); Needs attention (top 5 from `listNotifications`, incl. notes/inventory/drafts/assignments); Upcoming work dense table (soonest `job_start` first, cap 8); manager **+ New job** / staff My Jobs + Time off; A6/A7 list density. Time-off tip → Settings.
- [x] **A16** Product visual system — high-contrast tokens (`globals.css`); tenant `--primary` via `OrgTheme` + `lib/theme/primary-color` (fallback navy `#1e3a5f`); ink staff sidebar; open tables (no decorative card chrome); portal + login white-label; `PageHeader` / `StatusBadge`. Smoke: nydac Mike + Michaela.
- [x] **A17** Rejected out of primary feeds — denied jobs leave staff Jobs + portal Your jobs (collapsed **Rejected**); Notifications Inbox stays pending-only + collapsed **Rejected** history (`listRejectedItems`); Needs attention unchanged (already pending-only). Rows kept (`denied` status).
- [x] **A19** Jobs / My Jobs calendar — List | Calendar toggle (`?view=calendar`); month grid by `job_start`→`job_end`; A16 status colors; weekday dates (`Wed, Aug 20, 2026`) via `lib/format/date.ts`.
- [x] **A18a** Inventory IA — single staff nav **Inventory**; tabs Client \| Equipment \| Fleet; `?tab=` deep-links; legacy redirects; A16 open tables. (**A18b** warehouses deferred.)
- [x] **A18 Client cleanup** — big client title (no truncate) + switcher; quiet **N pending** toggle (closed by default); caption left / **+ Add …** button right (plain button, form below — no `<details>`); Client items view-first with ⋯ Edit/Delete; Equipment/Fleet only move Add top-right (tables unchanged).
- [x] **A18 fleet view + Equipment ⋯** — all staff roles **view** Fleet tab (D21); Manager/OrgAdmin only Add/Edit/Delete; Equipment rows match Client ⋯ Edit/Delete (no Save/Delete on every row). Clients stay portal-only. PR #40.
- [x] **A18 Inventory nested sidebar** — Inventory expands to Client | Equipment | Fleet in the staff sidebar (primary nav); `?tab=` deep-links kept; page segment tabs removed to avoid double chrome. PR #40.
- [x] **RowActions portal** — shared `RowActionsMenu` portals ⋯ menus to `document.body` (fixed + flip-up) so `.lp-table-wrap` overflow cannot clip; Client/Equipment/portal inventory + QuietRemove. Org Settings: removed Email from name; invites use `organizations.name`.
- [x] **A20** Marketing homepage product tour + public `/demo` guided walkthrough (static mocks, no login). Seed tenant **`northline`** (Summit Brands / Harbor Co.) for film/login; matches demo copy. Middleware allows `/demo` on apex.
- [x] **Global search** — staff + portal command palette (`components/search/command-palette.tsx`, `/api/search`); ⌘K / mobile trigger in dashboard + portal shells.
- [x] **Staff reports** — `/dashboard/reports` (jobs by status, upcoming load-ins, client activity); CSV export via `/api/reports/export`.
- [x] **Quotes & invoicing v1** — migrations `0026`–`0027`; staff quotes/invoices + portal approve; commercial settings; see `docs/internal/QUOTES_INVOICES_PLAN.md` (shipped note) + `docs/SCHEMA.md`.
- [x] **Tenant login errors** — failed credentials POST stays on tenant `/login?error=1` (`redirect: false` on `signIn`, not apex `AUTH_URL`).
---

## Current environments

| What | URL / value |
|------|-------------|
| **Prod tenant login** | https://test.logiparty.com/login (**still `test` on Neon main** — triple-seed / rename only when Jake asks) |
| **Prod marketing** | https://logiparty.com |
| **Local marketing** | http://localhost:3000 (unset `NEXT_PUBLIC_DEV_ORG_SLUG`) |
| **Local NYDAC** | http://nydac.localhost:3000 (`.env.local` → Neon **`dev`**) |
| **Local playground** | http://test.localhost:3000 |
| **Local Axis** | http://axis.localhost:3000 |
| **Local Northline** | http://northline.localhost:3000 (film seed · matches `/demo`) |
| **Public demo** | http://localhost:3000/demo (works with or without `NEXT_PUBLIC_DEV_ORG_SLUG`) · prod `https://logiparty.com/demo` |
| **Seed orgs** | `nydac` · `test` · `axis` · `northline` |
| **NYDAC OrgAdmin** | `ed@test.test` / seed password |
| **NYDAC manager** | `mike@test.test` / seed password |
| **Test OrgAdmin** | `boss@playground.test` / seed password |
| **Axis OrgAdmin** | `jordan@axis.test` / seed password |
| **Jake admin** | the admin account (your password) — linked to **nydac** |
| **AUTH_URL (correct)** | `https://logiparty.com` |
| **NEXT_PUBLIC_ROOT_DOMAIN** | `logiparty.com` |
| **NEXT_PUBLIC_DEV_ORG_SLUG** | Prefer **unset** locally → `localhost:3000` = marketing, `nydac.localhost:3000` = app. Only set `nydac` if you want bare localhost = tenant. Never set in Production. |
| **Do NOT set in prod** | `NEXT_PUBLIC_DEV_ORG_SLUG`, `ALLOW_DEV_ROLE_SWITCH` |
| **Neon branches** | Production = **`main`**; local = **`dev`** (never reset-seed on main) |

### Seed cheat sheet (local — `SEED_PASSWORD` in `.env.local`; see `lib/db/seed.ts`)

| Org | Local host | OrgAdmin | Manager | Client POC |
|-----|------------|----------|---------|------------|
| **nydac** · NYDAC | http://nydac.localhost:3000 | `ed@test.test` | `mike@test.test` | `michaela@redbull.test` (Red Bull) · also Monster / Gotham Glow |
| **test** · Acme | http://test.localhost:3000 | `boss@playground.test` | `riley@playground.test` | `nina@monster.test` (Monster) |
| **axis** · Axis Global Staging | http://axis.localhost:3000 | `jordan@axis.test` | `avery@axis.test` | `taylor@volt.test` (Volt Energy) |
| **northline** · Northline | http://northline.localhost:3000 | `riley@northline.test` | `morgan@northline.test` | `alex@summit.test` (Summit Brands) · `sam@harbor.test` (Harbor Co.) |

**NYDAC rich seed (Neon `dev`)** — busy warehouse for poking around:

| Status | Sample job |
|--------|------------|
| draft | Red Bull Holiday Window Concept |
| denied | Monster Rooftop Soft Ask |
| upcoming (partial) | Red Bull Summer Pop-Up · Monster Times Square Takeover |
| ready | Red Bull Brooklyn Mirage · Gotham Glow Fashion Week |
| completed | Red Bull Pier 17 Wrap |

Extra portal logins (same seed password): `sara@monster.nydac.test`, `maya@gothamglow.test`. Dev panel client button stays Michaela (Red Bull).

---

## Working rules

1. **One active item at a time.**
2. **Always update this file** in the same PR as the work.
3. **PROGRESS.md** = milestone tickets; **OPEN_TABS.md** = current queue.


## MKT1 — Separate public-site PR (2026-11-13)

Public presentation, pricing/access copy, and demo usability are implemented and locally browser-verified on `improve/public-site-clarity`. This work is independent of SEC1 / PR #75 and does not include its security changes. Review and deployment status belong to the separate PR. See [PUBLIC_SITE_PASS_2026-11-13.md](PUBLIC_SITE_PASS_2026-11-13.md).


## BRAND1 — Approved Handoff identity

Direction A is implemented on `brand/handoff-identity`, based on PR #76. Header, icons, public palette, and social assets use shared outlined vector artwork. See [HANDOFF_IDENTITY_2026-11-13.md](HANDOFF_IDENTITY_2026-11-13.md) for checks and branch order.


## APP1 — Workspace usability (2026-11-15)

- [x] Tenant-scoped workspace presentation and dashboard overview
- [x] Job preparation progress and section navigation
- [x] Mobile drawer keyboard/focus behavior and tenant-color contrast
- [x] Local desktop/mobile component QA, guided tour, and unit checks
- [ ] Draft PR review, safe authenticated workflow check, and release

See [WORKSPACE_USABILITY_2026-11-15.md](WORKSPACE_USABILITY_2026-11-15.md). Based on branding PR #77; no production data changes.
