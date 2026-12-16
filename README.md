# Logiparty

Logiparty is a multi-tenant web app for third-party logistics (3PL) companies that run warehouse, fleet and crew for live events, deliveries and corporate jobs. Each company gets its own workspace on its own subdomain, plus a white-label portal where its clients can request jobs and see their own inventory.

Live at [logiparty.com](https://logiparty.com). A demo tenant login is at [test.logiparty.com](https://test.logiparty.com/login).

![Logiparty landing page](docs/screenshot.png)

## What it does

- Invite-only accounts with four roles: org admin, manager, staff and client. Staff can carry capability tags such as driver or warehouse.
- Jobs are the unit of work. A job holds inventory lines, vehicles, crew, up to five locations, documents and an activity trail. Status moves from draft to upcoming to ready to completed (or denied). Managers set an optional requirements checklist (COI, delivery type, booth/room, venue logistics), duplicate jobs with new dates, print warehouse pull lists, and run strike return check-in with damage/missing billing.
- Client portal: clients request jobs, upload PDFs and images, and only see their own company's jobs and inventory. They can download a CSV inventory report (SKU, qty, location, receipts).
- Separate catalogs for client-owned inventory, the 3PL's own inventory and the fleet. Inbound receiving with photos increases stored qty; items can have a catalog photo and free-text warehouse location. CSV import for client and equipment catalogs. Items and vehicles are locked while a job is upcoming or ready and released after load-out.
- Operations: dispatch view (today/tomorrow), reports for inventory still out or returning late, monthly storage and per-receipt handling fees as draft invoices, invoice/payment CSV export for bookkeepers.
- Crew on assigned jobs can upload proof-of-delivery and damage photos; managers record actual hours per assignment for labor invoicing.
- Documents are stored in Cloudflare R2 and served with signed URLs.
- Time-off requests that managers approve, and an activity log scoped by role.
- White-label settings per org: name, logo, primary color and email from-name.
- Stripe billing is scaffolded (checkout, portal, webhook) but off unless the keys are set.

## How it works

- Each 3PL gets a subdomain. `{slug}.logiparty.com` loads that organization, and the main domain has the marketing site and shared sign-in (`proxy.ts`).
- Tenant data is kept apart with Postgres row-level security on `app.current_org_id`. The app's database role can't skip it. See `lib/db/index.ts` and the migrations in `lib/db/migrations/` (numbered SQL through `0039` on `main`).
- Sign-in uses Auth.js with email and password, scoped to the org's subdomain. The session carries the user's role, which server actions and pages check.
- Upcoming and ready jobs hold their inventory and trucks until load-out ends.
- Uploaded documents go to Cloudflare R2. Downloads use short-lived signed links, and the buckets aren't public.
- It runs on Vercel with Neon Postgres. Resend and Stripe are optional.

## Stack

Next.js 16 (App Router), React 19, Tailwind CSS 4, shadcn/ui, NextAuth v5, Drizzle ORM on Neon Postgres with row-level security, Cloudflare R2, Resend, deployed on Vercel.

## Running it locally

You need Node.js 20 or newer and a Postgres database (a free Neon project works).

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env.local` and fill in at least `DATABASE_URL` and `AUTH_SECRET` (generate one with `openssl rand -base64 32`). R2, Resend and Stripe are optional for local work.
3. Tenants are picked by subdomain, so add these to `/etc/hosts`:

   ```
   127.0.0.1 nydac.localhost
   127.0.0.1 test.localhost
   127.0.0.1 axis.localhost
   ```

4. Apply the migrations and seed the demo orgs:

   ```sh
   npm run db:migrate:sql
   npm run db:seed
   ```

5. Start the dev server with `npm run dev` and open `http://nydac.localhost:3000`.

The seed script creates demo organizations with sample users (see `docs/GETTING_STARTED.md` for emails). Locally, run `npm run db:seed` once: it uses `SEED_PASSWORD` from `.env.local`, or prints a generated `SEED_PASSWORD=…` line to your terminal (never committed). Seed refuses non-local `DATABASE_URL` hosts. Production seed accounts are unrelated — credentials live outside this repo.

Other scripts you might need: `npm run db:reset-seed -- --confirm` to wipe and reseed, `npm run test:integration` for the integration checks (requires `DATABASE_URL`), and `npm run db:verify-rls` to check the row-level security policies.

See [docs/how-logiparty-works.md](docs/how-logiparty-works.md) for a plain-English map of the whole system (with diagrams), and [docs/how-it-works.md](docs/how-it-works.md) for tenant routing, row-level security, and job lock rules in more technical detail.

## Project layout

- `app/` routes: the marketing site, `dashboard/` for staff, `portal/` for clients, `demo/`, and `api/`
- `lib/` server code: auth, database schema and migrations, jobs, inventory, storage, email
- `docs/` schema notes, decisions, staging setup, [how-logiparty-works](docs/how-logiparty-works.md), and [how-it-works](docs/how-it-works.md)
- `docs/internal/` agent playbooks and milestone trackers (not required to run the app)
- `scripts/` migration, seed and test scripts

Logiparty is an iteration of an earlier event-logistics prototype; the current codebase is a full multi-tenant rewrite aimed at production 3PL operations.

## Status

The MVP milestones and the 16-step warehouse/billing plan in `docs/internal/MASTER_PLAN.md` are on `main`. The app runs in production. Onboarding is by hand rather than public signup. Follow-on work is tracked in `docs/internal/OPEN_TABS.md`.

## License

Source-available for viewing only. See [LICENSE](LICENSE). All rights reserved — no use, copy, or distribution without permission.
