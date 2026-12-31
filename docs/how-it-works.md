# How it works

A tour of the parts of Logiparty that aren't obvious from the UI: how a request finds its tenant, how tenant data is isolated, how jobs lock inventory and vehicles, and what the optional integrations do. Paths are relative to the repo root.

For a visual, plain-English map of the whole system (routing, roles, job flow, demo, and deployments), see [how-logiparty-works.md](./how-logiparty-works.md).

## What it does end to end

A 3PL company (a "tenant" or org) gets a workspace at `{slug}.logiparty.com`. Its managers create jobs, attach inventory, a vehicle and crew to them, and the job moves from `draft` to `upcoming` to `ready` to `completed` (or `denied`, or `cancelled` if it is called off). The org's clients log into a separate portal on the same subdomain, where they can request jobs (which arrive as `draft`), upload documents and see only their own company's jobs and inventory.

## Tenant routing

`proxy.ts` (Next.js request proxy) runs on every request.

1. `lib/org/subdomain.ts` turns the Host header into an org slug: `nydac.logiparty.com` and `nydac.localhost` both give `nydac`. The apex domain and `www` give no slug (that's the marketing site). Bare `localhost` uses `NEXT_PUBLIC_DEV_ORG_SLUG` if set.
2. If the slug has no row in `organizations`, the request is redirected to the apex. If the database can't be reached, the check is skipped so real tenants keep working.
3. It reads the session JWT. Only the proxy sets the `x-org-slug` header (any client-supplied value is deleted first), falling back to the org slug in the JWT.
4. Anyone without a session is sent to `/login`, except for `/login`, `/invite/*`, public API routes (`/api/auth`, `/api/health`, `/api/stripe/webhook`, **`/api/cron/*`** — cron routes still require `Authorization: Bearer CRON_SECRET` in the handler), the apex homepage, the legal pages and `/demo`.
5. Users who are only clients are kept out of `/dashboard` and sent to `/portal`. Non-clients are kept out of `/portal`.

## Auth and roles

Login is NextAuth v5 with a credentials provider (`lib/auth/config.ts`). It needs email, password and org slug, and checks the password hash with bcrypt and that the user has a membership in that org. Sessions are JWTs that last 7 days and carry the org id, slug and the four role flags: org admin, manager, staff and client. The cookie is never trusted on its own: `auth()` (`lib/auth/index.ts`) reads the current `org_memberships` row once per page render, so a removed member is signed out and a role change applies on the next request. A password change ends that user's other sessions the same way. The proxy still reads only the cookie. When the two disagree, `requireSession()` sends the page through `/api/auth/refresh`, which rewrites or clears the cookie. Login allows 8 tries per 15 minutes per org and email, cleared on success, plus 100 failed tries per 15 minutes per IP. The counters live in the `rate_limits` table (`lib/auth/rate-limit.ts`), so they hold across serverless instances; password reset and the marketing lead form use the same table. If that table can't be reached, each instance falls back to counting in memory.

`lib/auth/permissions.ts` is the list of who can do what. Managers include org admins. **Crew-only staff** (staff flag without manager/org admin) are limited to My Jobs, Notifications, inventory views their tags allow, Settings, and Help — the proxy redirects other `/dashboard` paths to `/dashboard/my-jobs`. Staff can also carry capability tags (driver, warehouse and so on), and the `warehouse` tag lets staff manage inventory and, on jobs they are assigned to, record loaded quantities and check in returns. Any assigned crew can see the returns; only managers can bill for damage. Server actions in `lib/actions/` check these before doing anything.

New users only arrive by invite. Invites carry a random token and expire after 7 days (`lib/actions/invites.ts`). Accepting an invite only adds roles; it never removes ones the person already has. Someone who is both staff and a client contact lands in the dashboard and switches to the portal from the account menu.

Managers remove people on the Team and Clients pages (`lib/team/offboarding.ts`). Removal deletes the membership, never the `users` row. It expires the person's pending invites and takes them off open jobs (draft, upcoming or ready, and not over yet) as crew and job lead. Completed work, logged hours, activity and invoices stay. Someone who is both staff and a client contact keeps the other half.

## Data isolation

The database is Postgres on Neon, accessed with Drizzle over the HTTP driver (`lib/db/index.ts`). Isolation between orgs is enforced in the database with row-level security, not just in queries.

- The migrations in `lib/db/migrations/` turn on RLS for most of the tenant tables, with policies that compare `org_id` to the `app.current_org_id` setting.
- The connecting Neon role owns the tables and would bypass RLS, so migration `0009` creates a `logiparty_app` role without `BYPASSRLS`.
- `withOrgQuery` and `withOrgQueries` in `lib/db/index.ts` run a batch of `SET LOCAL ROLE logiparty_app`, then `set_config('app.current_org_id', ...)`, then the actual queries in one transaction. That is why tenant queries go through these helpers. A plain `set_config` doesn't carry across separate HTTP calls.
- Migration `0024` adds client-company isolation on top of that. A client-only session also sets `app.is_client`, `app.client_company_id`, and `app.current_user_id` in the same batch. Restrictive policies then limit that session to its own company's rows (`client_companies`, `jobs` and their child rows, `documents`, `client_inventory_items`, and read/insert on `client_inventory_requests`). `client_notes` and `availability_requests` are hidden from clients. Admin, manager, and staff sessions leave `app.is_client` false, so they still see the whole org. Who may write what stays in `lib/auth/permissions.ts`, not in SQL.
- Some code uses the plain `db` client outside RLS, on purpose: login, looking up the org for a session, the Stripe webhook and the cron route, which all have to work across orgs.
- `npm run db:verify-rls` and `npm run test:integration` check the policies.
- Apply SQL with a filename: `npm run db:migrate:sql -- <file>`. The runner has no journal and re-runs every migration if you omit the name.

Most mutations write an `activity_logs` row in the same transaction (`lib/activity/log.ts`).

## Jobs, locks and auto-ready

The interesting rules live in `lib/jobs/`.

- **Locks** (`lock-window.ts`): a job holds its inventory and vehicle while its status is `upcoming` or `ready`, until its `load_out_end` has passed. Every other status holds nothing. `status.ts` is the one place that says what each status means; it uses full maps, so a new status fails the typecheck until it is handled.
- **Inventory** (`inventory-locks.ts`): when a line is added or changed, `assertAssignmentFits` checks that the quantity fits in the item's total, minus what other locked jobs have already taken, minus what is already assigned on this job. It fails with a message that says how many are available.
- **Vehicles** (`fleet-locks.ts`): a vehicle locked on another job can't be assigned.
- **Activation** (`activation.ts`, `activation-guard.ts`): when a draft, denied or completed job moves to `upcoming` or `ready`, `activateJobHoldingLocks` re-checks all of its lines and vehicles. The check and the status change run in one batch: an org-wide transaction advisory lock (`pg_advisory_xact_lock`) makes a second activation wait, then the `UPDATE` only applies if the job still fits (the same rule in SQL). So two staff approving jobs that need the same stock at the same moment can't both succeed. This relies on Postgres' default READ COMMITTED isolation. Editing an already live job whose load-out end had passed so that it holds locks again goes through the same check (`saveJobFields`).
- **Live edits** (`locked-assignments.ts`): adding or raising an inventory line and assigning a vehicle use the same lock and an in-SQL check, so two managers can't both take the last units or the same truck. `scripts/job-locks-check.ts` proves it against a local Postgres.
- **Cancelling** (`cancel.ts`): an upcoming or ready job can be cancelled, which frees its stock and vehicles as soon as it commits. It is refused while any loaded units aren't returned, missing or damaged, and takes the same lock as loading, so goods can't go out on a job that was just cancelled. Cancelled jobs can't be reopened, only duplicated.
- **Goods still out** (`units-out.ts`): the same check refuses deleting a job, removing an inventory line, completing a live job (or moving it back to draft or denied), and moving its load-out end into the past. Other date changes are allowed, so an event can run longer. A completed or denied job can have its loaded count corrected down, but nothing more can be loaded on it.
- **Crew** (`availability-blocks.ts`): staff with approved time off overlapping the job's window are left out of the list of people you can assign.
- **Auto-ready** (`auto-ready.ts`): an `upcoming` job is promoted to `ready` once it has at least one load-in crew assignment, one load-out assignment, one vehicle, and every assigned inventory line is fully loaded (`quantity_loaded` at least `quantity_assigned`). It never demotes a job. The check runs after job, crew, inventory and fleet changes.
- `/api/cron/auto-ready` runs the same check over every org's upcoming jobs as a catch-up. It first marks sent or partially paid invoices with a balance `overdue` once their due date has passed in New York (`lib/commercial/overdue.ts`). **`vercel.json`** schedules it daily at **09:00 UTC** on Vercel (`Authorization: Bearer <CRON_SECRET>`). If `CRON_SECRET` is set it requires that header on every call. On production, if `CRON_SECRET` is missing, the route returns **503** (fail closed).

## Times and time zone

Each workspace has a time zone (`organizations.time_zone`, set by an admin in Settings, New York by default). Every typed time (job windows, quote event times, time off) is a wall-clock time in that zone. `lib/time/zone.ts` reads `datetime-local` values (`parseDateTimeLocal`), prefills edit forms the same way (`toDateTimeLocalValue`), and works out which day a moment falls on (`dateKeyIn`). These and the shared formatters take the zone as a required argument, so a forgotten one is a type error; get it from `getOrgTimeZone(orgId)`. Never use the server's clock (UTC on Vercel). "Today", the calendar, dispatch, report ranges, invoice dates and overdue checks all follow the workspace's day.

Stored values are real instants, so lock windows compare against the real time, and changing a workspace's zone moves the times shown for existing jobs without moving the jobs. The demo's sample data is written in New York time. Rows saved before typed times were read this way were stored as UTC wall-clock times and are moved once by `scripts/shift-times-to-new-york.ts`.

## Errors and health checks

- **Error pages**: `error.tsx` in the marketing, tenant, dashboard and portal route groups, plus `app/global-error.tsx`, show a neutral message, a reference number and a retry button. The number is Next's `digest`, which also appears in the Vercel logs.
- **Sentry** is off unless `NEXT_PUBLIC_SENTRY_DSN` is set at build time. It sends errors only (no tracing or replay). `lib/monitoring/scrub.ts` removes emails, query values, invite and reset tokens, headers, cookies and bodies, and events carry an `org_slug` tag. Errors that code catches and handles itself aren't reported.
- **`/api/health`** returns 200 when the app is serving and doesn't touch the database. Point the uptime monitor at `https://logiparty.com/api/health` every 5 minutes. Use the marketing host, because on a tenant host the proxy looks up the org in the database first.
- **`/api/health?check=db`** also runs one query with a 5 second limit and returns 503 if it fails. Use it by hand, or from a second monitor no more than once an hour, because each call wakes Neon.

## Integrations

Each of these is optional and the app degrades quietly when its keys are missing.

- **Cloudflare R2** (`lib/storage/r2.ts`): job documents are stored under a storage key, and downloads are 10-minute signed URLs. Uploads must be a PDF or an image (JPEG, PNG, GIF, WebP, HEIC/HEIF), at most 20 MB. `lib/storage/upload-check.ts` reads the file's first bytes to decide the type; the type the browser claims is never stored. SVG is refused. When a form's files total more than 4 MB, the browser sends them straight to R2 under `incoming/` first, because Vercel refuses requests over 4.5 MB (`lib/storage/send-large-files.ts`). The server reads them back and runs the same checks. The bucket needs a CORS rule allowing `PUT` from `https://*.logiparty.com` and a lifecycle rule that deletes `incoming/` after a day.
- **Resend** (`lib/email/`): tenant-branded transactional mail (React Email templates). The **From** address comes from **`EMAIL_FROM`** (verified domain, e.g. `notifications@mail.logiparty.com`); tenant sends use **`{orgName} <that-address>`**. Apex marketing lead notify uses the **Logiparty** display name with the same address. Legacy **`RESEND_FROM_EMAIL`** is only a fallback if `EMAIL_FROM` is unset. Without `RESEND_API_KEY`, links are logged and the app continues, except that in production the lead form shows an error if `RESEND_API_KEY` or `LEADS_NOTIFY_EMAIL` is missing. Per-user **`notify_email`** on `org_memberships` opts out of email. Client notes, document uploads and time off (request and decision) email from `lib/email/events.ts` after the response is sent. Uploads by one person on one job share one email per 10 minutes. The person who acted is never emailed, and demo or sandbox workspaces send no activity email.
- **Stripe** (`lib/stripe.ts`, `app/api/stripe/webhook`): a subscription scaffold. The webhook verifies the signature and handles `checkout.session.completed`, `customer.subscription.updated` and `customer.subscription.deleted`, which update the org's `billingStatus`. Nothing is locked when billing is unpaid. The same webhook records invoice payments from Payment Links (`checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`; the Stripe endpoint must send all five events). See `lib/commercial/stripe-payment.ts`: only `paid` checkouts count, the payment intent id makes repeats harmless, and money that no longer fits the balance is still recorded (`amount_paid_cents` can exceed `total_cents`, and a void invoice can have a payment), shown on the invoice page, written to the activity log and emailed to managers. Each link is single-use and is replaced when the balance changes (`payment-link.ts`).
- **Dev role switcher** (`lib/dev/role-switch.ts`): a local convenience for switching personas. Enabled only when `NODE_ENV` is `development`, `ALLOW_DEV_ROLE_SWITCH=true`, and `DEV_PERSONA_SEED_PASSWORD` is set (never on Vercel preview or production).

## Environment variables

Names only. See `.env.example`.

| Variable | Used for |
|---|---|
| `DATABASE_URL` | Neon connection (pooled) |
| `AUTH_SECRET`, `AUTH_URL`, `AUTH_TRUST_HOST` | NextAuth |
| `NEXT_PUBLIC_ROOT_DOMAIN` | Root domain for subdomain routing |
| `NEXT_PUBLIC_DEV_ORG_SLUG` | Local only. Makes bare localhost act as a tenant |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME` | Document storage |
| `RESEND_API_KEY`, `LEADS_NOTIFY_EMAIL` | Email |
| `EMAIL_FROM` | Verified send address (`Name <email>`). Tenants: `{orgName} <email>`; marketing: Logiparty + same email. `RESEND_FROM_EMAIL` legacy fallback only |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_ID` | Billing scaffold |
| `CRON_SECRET` | Bearer secret for `/api/cron/*` (proxy allows unauthenticated reach; route returns 401 without header) |
| `NEXT_PUBLIC_SENTRY_DSN` | Error tracking. Unset = off |
| `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN` | Source map upload during the build |
| `ALLOW_DEV_ROLE_SWITCH` | Local only |

## More detail

The schema, decision log and setup steps have their own pages in this folder: `SCHEMA.md`, `DECISIONS.md`, `GETTING_STARTED.md`, `GOLDEN_PATH.md`, and the system map in `how-logiparty-works.md`.

## Known limits

- The auto-ready cron is scheduled in `vercel.json` (09:00 UTC daily); set `CRON_SECRET` in Vercel.
- Accounts are created by invite or by the seed script. There is no public signup.
- There is no realtime layer. Nothing in the code pushes updates to open pages.
