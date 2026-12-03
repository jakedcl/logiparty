# Getting started with Logiparty

One page to go from zero → local dev → production. Read this first.

---

## Quick start (local)

```bash
cd logiparty
npm install
npm run db:migrate:sql   # first time only
npm run db:seed          # nydac + test + axis orgs + golden-path users
npm run dev              # http://nydac.localhost:3000
```

Add to `/etc/hosts` if you haven't:

```
127.0.0.1 nydac.localhost
127.0.0.1 test.localhost
127.0.0.1 axis.localhost
```

Copy `.env.example` → `.env.local` and fill `DATABASE_URL`, `AUTH_SECRET`, etc.
Set `NEXT_PUBLIC_DEV_ORG_SLUG=nydac` as the primary local tenant (or leave unset and use `*.localhost`).

**Seed password (local only):** `npm run db:seed` hashes one password for all seed users. Set `SEED_PASSWORD` in `.env.local`, or leave it unset and copy the `SEED_PASSWORD=…` line printed to your terminal (stdout only). Match `DEV_PERSONA_SEED_PASSWORD` if you use the dev persona panel. `db:seed` refuses Neon / remote `DATABASE_URL` values.

### Test logins (emails below — password is `SEED_PASSWORD` in `.env.local`)

**NYDAC** — New York Design and Construction (`http://nydac.localhost:3000`)

| Email | Role |
|-------|------|
| `ed@test.test` | Org admin (Ed) |
| `mike@test.test` | Manager (Mike Oso) |
| `tom@test.test` | Staff (warehouse) |
| `paul@test.test` | Staff (driver) |
| `michaela@redbull.test` | Client portal (POC · Red Bull) |
| `dom@redbull.test` | Client portal (Red Bull) |
| `sara@monster.nydac.test` | Client portal (POC · Monster Energy) |
| `maya@gothamglow.test` | Client portal (POC · Gotham Glow) |

NYDAC also has a **rich warehouse seed** (multi-client inventory, fleet, 6 jobs across draft → completed). Sample jobs: Holiday Window Concept · Summer Pop-Up · Monster Times Square · Brooklyn Mirage · Gotham Fashion Week · Pier 17 Wrap.

**test** — Acme Event Logistics playground (`http://test.localhost:3000`)

| Email | Role |
|-------|------|
| `boss@playground.test` | Org admin (Alex Boss) |
| `riley@playground.test` | Manager |
| `chris@playground.test` | Staff (warehouse) |
| `jamie@playground.test` | Staff (driver) |
| `nina@monster.test` | Client portal (POC · Monster) |
| `kai@monster.test` | Client portal |

**axis** — Axis Global Staging (`http://axis.localhost:3000`)

| Email | Role |
|-------|------|
| `jordan@axis.test` | Org admin (Jordan Hale) |
| `avery@axis.test` | Manager (Avery Quinn) |
| `casey@axis.test` | Staff (warehouse) |
| `blake@axis.test` | Staff (driver) |
| `taylor@volt.test` | Client portal (POC · Volt Energy) |
| `reese@volt.test` | Client portal |

Emails are **globally unique** — do not reuse cast emails across orgs.

**The admin account** is linked as NYDAC org admin on the current database. Use your existing password (not the seed password). Re-run anytime:

```bash
npm run db:relink-admin
```

---

## Production

| URL | Status (checked 2026-08-19) |
|-----|------------------------------|
| https://logiparty.com/api/health | **200** — `{"status":"ok"}` |
| https://logiparty.com/login | **200** (redirects to `www.logiparty.com/login`) |
| https://test.logiparty.com | **Prod tenant** (Neon `main` still older seed until intentional re-seed) |
| https://nydac.logiparty.com | Use after prod has a `nydac` org row |

After wildcard DNS is live, log in at the tenant that exists on **prod** (today: **https://test.logiparty.com**) with seed accounts or your personal admin. Local Neon **dev** has `nydac`, `test`, and `axis`.

Latest Vercel deployment: track **Production** on Vercel (repo `main`; includes marketing polish PR #43 / `006628d`).

---

## What was wiped vs what's fine

If you ran `npm run db:reset-seed -- --confirm` earlier:

| Removed | Kept |
|---------|------|
| `nydac` + `test` + `axis` orgs (and legacy `demo`/acme if present) and all their jobs, catalogs, fleet | Other orgs (if any) |
| Seed test accounts (nydac + playground + axis casts; also legacy `admin@demo.test`) | Personal accounts like the admin account |
| Client companies under seed orgs | — |

**Current state (after `npm run db:seed` on Neon `dev`):** **`nydac`** + **`test`** + **`axis`** exist, catalogs re-seeded, all three casts present. Personal admin re-linked to nydac.

`db:reset-seed` only touches seed orgs/users — it does **not** drop the whole database. But if Production shares the same `DATABASE_URL`, production sees the same wipe. Script refuses Neon `main` hostnames.

---

## Neon branch strategy

**Concept:** two databases, same schema. Local scripts only touch `dev`; live traffic stays on `main`.

| Env | Neon branch | Where `DATABASE_URL` lives |
|-----|-------------|----------------------------|
| **Local** | `dev` (pooled connection string) | `.env.local` only — never commit |
| **Production** | `main` (pooled connection string) | Vercel **Production** env only |

Done (A5, 2026-08-20): Neon project **logiparty** has branch `dev` forked from `main`. Local `.env.local` points at `dev`. Vercel Production stays on `main`.

- Safe locally: `npm run db:reset-seed -- --confirm` (only resets seed orgs on `dev`)
- Never point local at `main`, and never run reset-seed against Production

If you recreate `.env.local` from `.env.example`, copy the **`dev`** pooled connection string from the [Neon console](https://console.neon.tech) (project **logiparty** → branch **dev** → pooled).

See also [docs/STAGING.md](STAGING.md).

---

## Your 3 clicks in Vercel (if not done)

Open [vercel.com](https://vercel.com) → **logiparty** project:

### 1. Wildcard subdomain

**Settings → Domains** → Add `*.logiparty.com` (and ensure `logiparty.com` / `www.logiparty.com` are verified).

Without this, tenant subdomains will not resolve (SSL/connect errors).

### 2. Environment variables checklist

**Settings → Environment Variables** — Production must have (values not shown here):

| Variable | Notes |
|----------|-------|
| `DATABASE_URL` | Neon **main** branch pooled URL — must differ from local dev after you split branches |
| `AUTH_SECRET` | `openssl rand -base64 32` |
| `AUTH_URL` | `https://logiparty.com` (apex — **not** a tenant subdomain; see internal OPEN_TABS A2) |
| `AUTH_TRUST_HOST` | `true` (required so login works on `*.logiparty.com`) |
| `NEXT_PUBLIC_ROOT_DOMAIN` | `logiparty.com` |
| `NEXT_PUBLIC_DEV_ORG_SLUG` | **Local only** — do not set in Production |
| `R2_*` | If using document uploads (M4+) |
| `RESEND_*` | If using email invites |
| `STRIPE_SECRET_KEY` | Optional — leave empty until ready |
| `STRIPE_WEBHOOK_SECRET` | Optional — from Stripe Dashboard webhook endpoint |
| `STRIPE_PRICE_ID` | Optional — recurring Price id (`price_…`) |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Optional — only if you add embedded Checkout later |

Never commit `.env.local`.

### Stripe (when you have keys)

1. Create a Product + recurring Price in Stripe Dashboard → copy `price_…` into `STRIPE_PRICE_ID`.
2. Add `STRIPE_SECRET_KEY` (test `sk_test_…` first) on Vercel **and** local `.env.local`.
3. Webhook endpoint (apex, not tenant): **`https://logiparty.com/api/stripe/webhook`**
   - Events: `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`
   - Paste signing secret into `STRIPE_WEBHOOK_SECRET`
4. Enable Customer Portal in Stripe Dashboard (payment method update / cancel).
5. Run migration `0019_m6_org_billing.sql` on Neon **prod `main`** when ready (`npm run db:migrate:sql` against prod URL — or run that file only). Dev branch can be migrated locally anytime.
6. Settings → Billing (OrgAdmin / Manager): Subscribe / Manage billing. App does **not** lock out unpaid orgs during pilot.

**Neon ↔ Vercel integration gotcha:** Neon may inject `DATABASE_URL_UNPOOLED` into Production. This app reads **`DATABASE_URL` only** (`lib/db/index.ts`). You must add **`DATABASE_URL`** (pooled, `…-pooler…`) scoped to **Production** — Development-only is not enough. Then redeploy.

Log in at the **prod** tenant URL (today **`https://test.logiparty.com/login`**), not apex `logiparty.com`.

**Deployments** → latest **Production** → **Redeploy** (after domain + env changes).

---

## Useful commands

```bash
npm run dev                    # local app
npm run db:seed                # idempotent — safe to re-run (nydac + test + axis)
npm run db:reset-seed -- --confirm   # wipe seed filler; re-seed all three orgs
npm run db:relink-admin        # re-link personal email as nydac admin
npm run test:integration       # RLS / RBAC smoke tests
```

With the dev server running and a seeded DB:

```bash
BASE_URL=http://nydac.localhost:3000 npx tsx scripts/golden-path-walk.ts
BASE_URL=http://nydac.localhost:3000 npm run test:role-walk
```

`golden-path-walk` exercises the full job loop; `test:role-walk` is a lighter per-role HTTP QA pass (nav, search, RBAC redirects).

---

## Next build work

MVP + optional Stripe scaffold are in. Remaining M6 (self-serve signup, custom domains) waits until Jake asks. Track in [docs/internal/PROGRESS.md](internal/PROGRESS.md) and [docs/internal/HOW_TO_BUILD.md](internal/HOW_TO_BUILD.md).
