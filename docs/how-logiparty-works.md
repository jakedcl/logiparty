# How LogiParty works

A plain-English map of the whole application: who uses it, how traffic is routed, what each role sees, how jobs move through the system, how the public demo works, and how code reaches production. For implementation detail (RLS batches, lock math, env vars), see [how-it-works.md](./how-it-works.md).

LogiParty is one Next.js codebase deployed twice: the real product on [logiparty.com](https://logiparty.com) and company subdomains, and a **public demo** where each visitor gets a private copy of a sample 3PL (“Northline”) on a sandbox database.

## The whole system

LogiParty runs event-logistics companies through the full warehouse loop — **receive → store → stage → deliver → strike → return → bill** — plus jobs, trucks, crew, quotes and invoices, and a branded portal for their clients. Each company gets its own subdomain.

In the diagram below, **blue** is the production product, **yellow** is the public demo, and **cyan** is external services.

```mermaid
flowchart TB
  Prospect["Prospect — shopping for software"]
  Team["Company team — admin, manager, crew"]
  ClientUser["Their client — the company's customer"]
  Visitor["Demo visitor — anyone, no login"]

  Marketing["logiparty.com — marketing, pricing, demo links, leads"]
  TenantHost["{company}.logiparty.com — one workspace per company"]
  DemoHost["try.logiparty.com — public try-it demo"]

  Router["Router — proxy.ts"]
  Login["Login — Auth.js, email + password + company, 7-day session"]
  Dashboard["Staff dashboard — /dashboard"]
  Portal["Client portal — /portal — white-label, own company only"]
  DemoCopy["Your own Northline copy — dashboard + portal + demo toolbar"]

  ProdDB[("Neon production DB — Postgres, RLS per company")]
  SandboxDB[("Neon sandbox DB — demo copies only")]
  R2["Cloudflare R2 — job documents, receiving & catalog photos, quote & invoice PDFs"]
  Resend["Resend — invites, job/crew email, lead alerts"]

  Prospect --> Marketing
  Team --> TenantHost
  ClientUser --> TenantHost
  Visitor --> DemoHost

  Marketing --> Router
  TenantHost --> Router
  DemoHost --> Router
  Marketing -. "Try the live demo" .-> DemoHost

  Router --> Login
  Login -->|"team"| Dashboard
  Login -->|"clients"| Portal
  Router -->|"/demo/launch"| DemoCopy

  Dashboard --> ProdDB
  Portal --> ProdDB
  DemoCopy --> SandboxDB
  Dashboard --> R2
  DemoCopy --> R2
  Dashboard --> Resend
  DemoCopy --> Resend

  classDef product fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
  classDef demo fill:#fef9c3,stroke:#ca8a04,color:#713f12
  classDef service fill:#cffafe,stroke:#0891b2,color:#164e63

  class Marketing,TenantHost,Router,Login,Dashboard,Portal,ProdDB product
  class DemoHost,DemoCopy,SandboxDB demo
  class R2,Resend service
```

**Row-level security (RLS)** means the database refuses to return another company's rows, so a bug in a page cannot leak data across tenants. Client sessions are narrowed further: only their client company's jobs, inventory, documents, quotes and invoices.

## How a request finds the right company

The router (`proxy.ts`) runs before every page. It takes the company from the **subdomain** (for example `nydac.logiparty.com` → `nydac`), never from anything the browser sends. It strips client-supplied `x-org-slug`, then sets that header itself (and may fall back to the org slug in the session JWT).

```mermaid
flowchart TD
  Start["Request arrives"]
  Host{"Which host?"}

  Start --> Host

  Host -->|"logiparty.com / www"| Apex["Marketing: /, /pricing, /demo, /privacy, /terms, …"]
  Host -->|"company.logiparty.com"| Exists{"Company exists in DB?"}
  Host -->|"try.logiparty.com (or logiparty-northline-sandbox.vercel.app)"| DemoRoot["Unauthenticated visitors → /demo/launch"]

  Exists -->|no| ApexRedirect["Redirect to logiparty.com"]
  Exists -->|yes| LoggedIn{"Logged in?"}

  LoggedIn -->|no| LoginPage["/login — also /invite/*, password reset"]
  LoggedIn -->|yes| Role{"Role?"}

  Role -->|client| PortalOnly["/portal — clients only"]
  Role -->|"crew-only staff"| MyJobs["/dashboard/my-jobs — limited pages"]
  Role -->|"manager / admin"| FullDash["/dashboard — full staff UI"]

  Apex --> Protected{"Protected path without session?"}
  Protected -->|dashboard, portal, private API| ApexLogin["/login on apex or tenant"]
```

**Checks you can repeat:** [test.logiparty.com](https://test.logiparty.com) sends anonymous users to `/login`; a made-up subdomain bounces to the marketing site; [try.logiparty.com](https://try.logiparty.com/) sends visitors to `/demo/launch`.

## Who sees what

| Role | Lands on | Can use |
|------|----------|---------|
| Org admin | `/dashboard` | Everything a manager can, plus company settings, quote and invoice settings (rates, tax), and promoting other admins |
| Manager | `/dashboard` | Jobs (requirements checklist, duplicate, pull list, return check-in, run sheet), **dispatch** (today/tomorrow), calendar, inventory (client + equipment + fleet, CSV import, inbound receive with R2 photos), clients, team and invites, crew availability, quotes, invoices (including **storage billing** and bookkeeper CSV export), reports (**out now** / **returning late**), activity |
| Crew-only staff | `/dashboard/my-jobs` | Assigned jobs (upload POD/damage photos when on the job, printable pull list), notifications, inventory (within tag rules), profile and time off, help. Tags such as **driver** or **warehouse** add abilities; **warehouse** can manage stock and record quantities loaded |
| Client | `/portal` | Their own company only: jobs and job requests (editable until the team answers), documents, stored inventory (with receipts, location, catalog photos, **CSV inventory report**), change requests, quotes (approve or decline), invoices, notes to the 3PL |

Accounts are **invite-only**. There is no public signup. Invites expire after seven days.

## The core business flow

Job status (draft → upcoming → ready → completed) is the spine. Warehouse receiving, strike return, and recurring storage sit alongside it.

```mermaid
flowchart TD
  Req["Client requests a job — portal; manager notified by email"]
  Draft["Job: draft — holds no inventory or vehicles yet"]
  Quote["Quote — draft → sent → client approves or declines"]
  QuoteConvert["Approved quote → convert to job — still draft until staff activates"]
  Deny["Job: denied"]
  Upcoming["Job: upcoming — locks inventory & vehicle until load-out ends"]
  Assign["Assign crew, truck, gear — load-in + load-out crew, vehicle; warehouse records quantity loaded"]
  Ready["Job: ready — auto-ready when requirements met"]
  Done["Job: completed"]
  Cancelled["Job: cancelled — releases inventory & vehicle"]
  Invoice["Invoice from job — draft → sent → partially paid / paid"]

  Req --> Draft
  Quote --> Draft
  QuoteConvert --> Draft
  Draft -->|"manager declines"| Deny
  Draft -->|"approve → upcoming/ready"| Upcoming
  Upcoming --> Assign
  Assign --> Ready
  Ready --> Done
  Upcoming -->|"called off, nothing out"| Cancelled
  Ready -->|"called off, nothing out"| Cancelled
  Done --> Invoice
```

### Warehouse and billing lifecycle

```mermaid
flowchart LR
  subgraph receive_store ["Receive & store"]
    Inbound["Inbound receive — qty, carrier, condition, R2 photos"]
    Catalog["Catalog — SKU, warehouse location, optional item photo"]
    Stored["Stored quantity — client catalog + portal visibility"]
    Inbound --> Stored
    Catalog --> Stored
  end

  subgraph stage_deliver ["Stage & deliver"]
    Pull["Pull list — print by location / SKU"]
    Load["Stage on job — assign lines, quantity loaded"]
    Ship["Deliver — crew, vehicle, job requirements on file"]
    Pull --> Load --> Ship
  end

  subgraph strike_return ["Strike & return"]
    Strike["Load-out / strike"]
    CheckIn["Return check-in — returned, missing, damaged + notes/photos"]
    Late["Reports — Out now, Returning late"]
    Strike --> CheckIn --> Late
  end

  subgraph bill ["Bill"]
    JobInv["Job invoice — equipment, labor from actual hours, damage_loss lines"]
    Storage["Monthly storage drafts — per-client rates"]
    Handling["Handling fees from receipts — draft invoice lines"]
    Export["Bookkeeper CSV — invoices & payments date range"]
    JobInv --> Export
    Storage --> Export
    Handling --> Export
  end

  Stored --> Pull
  Ship --> Strike
  CheckIn --> JobInv
  Inbound --> Handling
  Stored --> Storage
```

**Supporting operations (managers):** **Today** lists the next seven days of load-ins/load-outs with client, address, truck, and crew, and marks runs that need fixing. Each job page is split into four stages, **Plan, On the truck, After strike, Billing**, and opens on the one the job is in. **Duplicate job** copies a setup into a new draft with fresh dates. **CSV import** seeds client or equipment catalogs. Clients download their own inventory CSV from the portal.

**Rules that matter:**

- Once a job is **upcoming** or **ready**, it reserves its inventory and truck until **load-out ends**. Draft, denied, cancelled, and completed jobs hold nothing.
- **Internal notes** on a job never reach clients. A client sees the notes field only while it still holds what they typed in their own request; once staff change it, it is staff-only.
- An upcoming or ready job can be **cancelled**, unless goods are still loaded or out. It can’t be reopened; duplicate it instead.
- Two people cannot approve conflicting jobs that need the same stock at the same moment (activation uses an org-wide advisory lock and a conditional status update).
- Crew with **approved time off** overlapping the job window are hidden from assignment lists.
- **Auto-ready** promotes `upcoming` → `ready` when there is load-in crew, load-out crew, a vehicle, and every inventory line is fully loaded (`quantity_loaded` ≥ `quantity_assigned`). A daily cron on production catches stragglers (09:00 UTC).
- The **notifications** page surfaces job requests, client notes, inventory requests, quotes awaiting a reply, quote responses, and crew assignments.
- **Job requirements** (optional): COI required/received, delivery type (venue, advance warehouse, marshaling yard), booth or room number, and venue logistics notes for staff (dock, elevator, move-in).
- **Strike return check-in** records per-line returned, missing, and damaged counts (≤ quantity loaded); managers can add **damage/loss** lines to a draft invoice.
- **Storage and handling** billing never auto-sends: managers generate **draft** invoices for a calendar month and optional per-receipt handling fees, then use the normal send flow.
- **Actual crew hours** on assignments can feed labor line suggestions when creating an invoice from a job.

## How the public demo works

Marketing links (nav, footer, homepage, pricing) on logiparty.com point at [**https://try.logiparty.com/demo/launch**](https://try.logiparty.com/demo/launch) (production sets `NEXT_PUBLIC_NORTHLINE_PUBLIC_DEMO_ORIGIN` to that origin).

```mermaid
flowchart TD
  CTA["Demo link on logiparty.com"]
  Launch["/demo/launch — Start demo button"]
  Cookie{"`nlp_demo_instance` cookie and copy still exists?"}
  Reuse["Reuse copy — refresh last-seen time"]
  Create["Create copy — new Northline org `nlp-<id>` in sandbox DB"]
  Morgan["Signed in as Morgan (manager) — real login, roles, RLS"]
  UI["Dashboard + portal + demo toolbar"]
  Hint["First-visit hints — once per browser"]
  Switch["Switch role — 6 personas"]
  SimDay["Simulated day — clock, locks, calendar follow"]
  Reset["Reset Northline — fixture back to start"]
  Idle{"No visits for 2+ hours?"}
  Cron["Hourly cron deletes idle copy"]

  CTA --> Launch
  Launch -->|"click (opening the page creates nothing)"| Cookie
  Cookie -->|yes| Reuse
  Cookie -->|no| Create
  Reuse --> Morgan
  Create --> Morgan
  Morgan --> UI
  UI --> Hint
  UI --> Switch
  UI --> SimDay
  UI --> Reset
  UI --> Idle
  Idle -->|yes| Cron
```

Each visitor's copy is its **own organization** in one shared sandbox database (not a separate Neon project per visitor). The demo deployment only provisions or wipes data when `NORTHLINE_SANDBOX_DATABASE=1`, so it cannot mutate production.

**Personas on the toolbar:** org admin, manager, warehouse, driver, and two client-company users (Summit and Harbor).

## How code gets live

```mermaid
flowchart LR
  PR["Pull request — github.com/jakedcl/logiparty"]
  CI["GitHub Actions — lint, typecheck, unit tests, build (no DB)"]
  Main["Merge to main"]
  VProd["Vercel: logiparty — auto-deploy"]
  VDemo["Vercel: logiparty-northline-sandbox — auto-deploy"]
  CronReady["Daily auto-ready cron — 09:00 UTC — production only"]
  CronDemo["Hourly demo cleanup — sandbox deployment only"]

  PR --> CI
  CI --> Main
  Main --> VProd
  Main --> VDemo
  VProd --> CronReady
  VDemo --> CronDemo
```

Both Vercel projects build the **same commit** from `main`. They differ in environment: domains, `DATABASE_URL`, and demo-related flags (`NEXT_PUBLIC_NORTHLINE_PUBLIC_DEMO_HOST`, `NORTHLINE_SANDBOX_DATABASE`, etc.). The production project serves `logiparty.com`, `www`, and `*.logiparty.com`. The sandbox project serves the public demo at [try.logiparty.com](https://try.logiparty.com/); [logiparty-northline-sandbox.vercel.app](https://logiparty-northline-sandbox.vercel.app/) still works too. The sandbox accepts both hosts because its `NEXT_PUBLIC_NORTHLINE_PUBLIC_DEMO_HOST` lists them comma-separated.

On the demo project, the **auto-ready** cron is a no-op. On production, the **demo cleanup** cron removes zero rows because public-demo features are not enabled there.

## Where things live

| Thing | Where |
|-------|--------|
| Code | [github.com/jakedcl/logiparty](https://github.com/jakedcl/logiparty) (`main`) |
| Router | `proxy.ts`, `lib/org/subdomain.ts` |
| Login and roles | `lib/auth/` (`config.ts`, `permissions.ts`, `staff-access.ts`) |
| Business logic | `lib/actions/` (per feature), `lib/jobs/` (locks, auto-ready) |
| Database schema | `lib/db/schema.ts`, `lib/db/migrations/` (through `0039`), [SCHEMA.md](./SCHEMA.md) |
| Master plan (shipped) | `docs/internal/MASTER_PLAN.md` — 16 warehouse/billing steps, PRs #115–#132 |
| Public demo | `lib/northline-sandbox/`, `app/demo/launch/`, `app/api/cron/cleanup-northline-public-demos/` |
| Production hosting | Vercel team `dcldev`, project **logiparty** |
| Demo hosting | Vercel team `dcldev`, project **logiparty-northline-sandbox** — [try.logiparty.com](https://try.logiparty.com/) (`/demo/launch`) |
| Production database | Neon project `dry-feather-91881244` (identifiers only — not connection strings) |
| Demo database | Neon project `withered-brook-04470415` |
| Files | Cloudflare R2 (about **10-minute** signed download links) |
| Email | Resend — tenant sends as `{Company name} <notifications@…>` (see [how-it-works.md](./how-it-works.md)) |
| Deeper docs | [how-it-works.md](./how-it-works.md), [DECISIONS.md](./DECISIONS.md), `docs/internal/` (agent playbooks) |

## Not shown or not verified here

- **Stripe** is implemented (subscriptions and invoice payment links) but stays inactive without API keys; this doc does not assert whether production keys are set.
- **R2** bucket and **Resend** account were not inspected here — only the application code paths.
- The repo still supports an older **private shared Northline sandbox** (`NEXT_PUBLIC_NORTHLINE_SANDBOX_HOST`); the `logiparty-northline-sandbox` Vercel project is configured for the **public per-visitor demo** instead.
- **[demo.logiparty.com](https://demo.logiparty.com)** is a normal production tenant (“Demo Warehouse Co”) with a sign-in page — **not** the public try-it demo.
- Any other unused `*.logiparty.com` name (for example a hostname that is not a real org slug) hits production routing and redirects to the marketing site; do not point demo traffic at `*.logiparty.com` unless it is an intentional tenant subdomain.