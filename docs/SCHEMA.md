# SCHEMA.md — Logiparty database

Source of truth for Drizzle schema and RLS. Do not add tables or columns without updating this file.

All `id` fields are UUID v4 unless noted. All timestamps are `timestamptz`.

---

## Enums

```ts
org_role: 'OrgAdmin' | 'Manager' | 'Staff' | 'Client'
job_status: 'draft' | 'upcoming' | 'ready' | 'completed' | 'denied' | 'cancelled'
assignment_phase: 'LoadIn' | 'LoadOut'
assignment_role: 'Driver' | 'Laborer' | 'Lead'
job_inventory_item_type: 'client' | 'org'
availability_status: 'Pending' | 'Approved' | 'Denied'
uploader_role: 'manager' | 'client'
inventory_request_type: 'add' | 'qty_change' | 'remove'
inventory_request_status: 'pending' | 'approved' | 'denied'
quote_status: 'draft' | 'sent' | 'approved' | 'declined' | 'expired' | 'void'
invoice_status: 'draft' | 'sent' | 'partially_paid' | 'paid' | 'void' | 'overdue'
commercial_line_kind: 'equipment' | 'labor' | 'fleet' | 'fee' | 'discount' | 'tax' | 'deposit' | 'custom' | 'damage_loss' | 'adjustment'
rate_unit: 'each' | 'day' | 'hour' | 'flat' | 'percent'
```

*Client notes have no enum — unread = `read_at IS NULL`.*

Staff capability tags (string slugs): `driver`, `warehouse`, `forklift`, `lead`, `rigger`, `staging`

---

## Core tenancy

### `organizations`
| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| slug | text UNIQUE | Subdomain: `{slug}.logiparty.com` |
| name | text | Display name |
| logo_url | text | Nullable |
| primary_color | text | Hex, e.g. `#2563eb` |
| email_from_name | text | Legacy / unused by UI — outbound mail uses `name` (`email_from_name ?? name` fallback in mailer) |
| stripe_customer_id | text | Nullable — Stripe Customer for org billing |
| stripe_subscription_id | text | Nullable — Stripe Subscription id |
| billing_status | text | Nullable soft gate |
| quote_prefix, invoice_prefix, next_quote_number, next_invoice_number | text/int | Commercial numbering |
| default_tax_rate_bps, tax_label, tax_id | int/text | Quote/invoice tax |
| payment_terms_days, quote_valid_days | int | Defaults |
| invoice_footer_text | text | PDF footer |
| time_zone | text | IANA zone, default `America/New_York`. How typed times are read and all times and days are shown (0045) |
| created_at | timestamptz | |

### `users`
| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | Global identity |
| email | text UNIQUE | |
| password_hash | text | Nullable if OAuth later |
| first_name | text | |
| last_name | text | |
| created_at | timestamptz | |

### `org_memberships`
| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| org_id | uuid FK → organizations | |
| user_id | uuid FK → users | UNIQUE(org_id, user_id) |
| role | org_role | Primary role |
| is_staff | boolean | If true, eligible for crew picker |
| is_manager | boolean | If true, manager permissions |
| is_org_admin | boolean | If true, org admin permissions |
| is_client | boolean | If true, portal only |
| notify_email | boolean | Email notifications (default true) |
| created_at | timestamptz | |

*Note: A user can be `is_manager` and `is_staff` together. Crew picker includes only `is_staff = true`.*
*FK: `org_id` → organizations **ON DELETE CASCADE** (deleting an org removes memberships). `user_id` → users **ON DELETE CASCADE**. Deleting an org does **not** delete `users` rows — orphaned users must be deleted explicitly (see `db:reset-seed`).*

### `staff_capability_tags`
| Column | Type | Notes |
|--------|------|-------|
| membership_id | uuid FK → org_memberships | |
| tag | text | e.g. `warehouse` |
| PK | (membership_id, tag) | |

---

## Client companies

### `client_companies`
| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| org_id | uuid FK | RLS |
| name | text | e.g. "Red Bull" |
| created_at | timestamptz | |

### `client_company_storage_rates` (BILL-STORAGE)
| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| org_id | uuid FK | RLS |
| client_company_id | uuid FK → client_companies | UNIQUE(org_id, client_company_id) |
| monthly_flat_cents | int | ≥ 0; optional monthly facility fee for storage |
| monthly_per_unit_cents | int | ≥ 0; multiplied by stored unit count (below) |
| handling_per_receipt_cents | int | ≥ 0; flat handling fee per inbound receipt (`BILL-HANDLING`) |
| handling_per_piece_cents | int | ≥ 0; per-piece handling on each receipt’s `quantity_received` |
| updated_at | timestamptz | |

**Storage rate model (v1):** For a calendar month `YYYY-MM`, charge = `monthly_flat_cents` (if &gt; 0) plus `monthly_per_unit_cents × stored_unit_count` (if per-unit &gt; 0 and count &gt; 0). **Stored unit count** = sum of `client_inventory_items.total_quantity` for that client company at generation time. No proration or tiers. Storage rate fields default to 0 (no charge until configured).

**Handling rate model (v1):** Per inbound `client_inventory_receipts` row, charge = `handling_per_receipt_cents` (if &gt; 0) plus `handling_per_piece_cents × quantity_received` (if per-piece &gt; 0). Managers add one combined `fee` invoice line per receipt to a **draft** invoice; rates live on this same row as storage (one rate card per client company).

### `storage_billing_runs` (BILL-STORAGE)
| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| org_id | uuid FK | RLS |
| client_company_id | uuid FK | |
| storage_billing_month | text | `YYYY-MM`; UNIQUE(org_id, client_company_id, storage_billing_month) |
| invoice_id | uuid FK → invoices | Draft invoice created for this month |
| created_by_user_id | uuid FK → users | Nullable |
| created_at | timestamptz | |

One row per client per billed month — idempotent draft generation. Manager sends/charges via normal invoice flows only.

### `client_users`
| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| org_id | uuid FK | RLS |
| client_company_id | uuid FK | |
| user_id | uuid FK → users | |
| title | text | Job title at company |
| created_at | timestamptz | |

---

## Catalogs

### `inventory_items` (our inventory / Equipment tab)
| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| org_id | uuid FK | RLS |
| sku | text | |
| name | text | |
| description | text | |
| total_quantity | int | |
| warehouse_location | text | Nullable; free-text pick location (e.g. `LIC · Rack B3`) |
| created_at | timestamptz | |

3PL-owned gear (dollies, hand tools, general stock). UI label: **Equipment** (Inventory hub). Not fleet; not client-owned assets.

### `client_inventory_items`
| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| org_id | uuid FK | RLS |
| client_company_id | uuid FK | |
| sku | text | |
| name | text | |
| description | text | |
| total_quantity | int | |
| photo_storage_key | text | Nullable; R2 object key for one catalog photo (not a public URL). Northline demo fixtures may store a static `seed/…` path served from `public/`. |
| warehouse_location | text | Nullable; free-text pick location (e.g. `LIC · Rack B3`) |
| created_at | timestamptz | |

Clients do **not** edit this catalog directly. They submit rows in `client_inventory_requests`; managers approve (apply) or deny. Inbound **receipts** (`client_inventory_receipts`) increase `total_quantity` and are logged separately from portal change requests.

### `client_inventory_receipts`
| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| org_id | uuid FK | RLS |
| client_company_id | uuid FK | |
| client_inventory_item_id | uuid FK → client_inventory_items | RESTRICT on delete |
| quantity_received | int | CHECK > 0 |
| carrier | text | Nullable |
| condition_notes | text | Nullable |
| weight_lbs | numeric(10,2) | Nullable |
| received_by_user_id | uuid FK → users | Staff who confirmed receipt |
| handling_invoice_line_id | uuid FK → invoice_lines | Nullable; set when handling fee line added. `ON DELETE SET NULL` so removing the draft line before send makes the receipt billable again |
| created_at | timestamptz | |

*Staff receive flow inserts a row, bumps `client_inventory_items.total_quantity`, and writes client-visible `activity_logs`. Photos in `client_inventory_receipt_photos`.*

### `client_inventory_receipt_photos`
| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| org_id | uuid FK | RLS |
| receipt_id | uuid FK → client_inventory_receipts | CASCADE |
| file_name | text | |
| storage_key | text | R2 object key (not a public URL) |
| file_size_bytes | int | |
| mime_type | text | |
| created_at | timestamptz | |

### `client_inventory_requests`
| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| org_id | uuid FK | RLS |
| client_company_id | uuid FK | |
| requested_by_user_id | uuid FK → users | Client who submitted |
| type | inventory_request_type | `add` \| `qty_change` \| `remove` |
| client_inventory_item_id | uuid FK → client_inventory_items | Nullable; required for qty/remove |
| proposed_sku | text | Nullable; used for `add` |
| proposed_name | text | Nullable; used for `add` |
| proposed_description | text | Nullable; used for `add` |
| proposed_quantity | int | Nullable; used for `add` / `qty_change` |
| reason | text | Required — why the change |
| status | inventory_request_status | `pending` \| `approved` \| `denied` |
| reviewer_user_id | uuid FK → users | Nullable until reviewed |
| reviewed_at | timestamptz | Nullable |
| review_note | text | Optional manager note (esp. deny) |
| created_at | timestamptz | |
| updated_at | timestamptz | |

*Approve applies to `client_inventory_items`: `add` inserts a row; `qty_change` updates `total_quantity`; `remove` deletes the catalog row (same as staff delete). Deny only updates status + review fields.*

### `client_notes`
| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| org_id | uuid FK | RLS |
| client_company_id | uuid FK | |
| sent_by_user_id | uuid FK → users | Client who sent |
| subject | text | Optional |
| body | text | Required |
| read_at | timestamptz | Nullable — null = unread (staff inbox) |
| read_by_user_id | uuid FK → users | Nullable until a manager marks read |
| created_at | timestamptz | |

*One-way v1: client → 3PL only. Not tied to a job or inventory SKU. No threading. Managers/OrgAdmins see unread in Notifications and can mark read.*

### `fleet_vehicles`
| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| org_id | uuid FK | RLS |
| name | text | e.g. "Box Truck 12" |
| plate | text | Nullable |
| description | text | |
| is_active | boolean | default true |
| created_at | timestamptz | |

### `tools` *(deprecated — do not use)*

**Deprecated:** v1 unified hand tools and small equipment into `inventory_items` ("Our inventory"). Table kept in DB for migration safety; no app reads/writes.

| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| org_id | uuid FK | RLS |
| sku | text | Nullable |
| name | text | |
| total_quantity | int | default 1 |
| created_at | timestamptz | |

---

## Jobs

### `jobs`
| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| org_id | uuid FK | RLS |
| client_company_id | uuid FK | |
| name | text | |
| status | job_status | `cancelled` (migration `0044`) is set only by Cancel job, from `upcoming`/`ready`, and is final. When and why is in `activity_logs` (`metadata.reason`). Rules per status: `lib/jobs/status.ts` |
| job_start | timestamptz | |
| job_end | timestamptz | |
| load_in_start | timestamptz | |
| load_in_end | timestamptz | |
| load_out_start | timestamptz | |
| load_out_end | timestamptz | |
| client_poc_name | text | |
| client_poc_phone | text | |
| job_lead_user_id | uuid FK → users | Nullable |
| notes | text | |
| created_by | uuid FK → users | |
| created_at | timestamptz | |
| updated_at | timestamptz | |
| quote_id | uuid FK → quotes | Nullable — linked commercial quote |
| quote_version | int | Nullable |
| coi_required | boolean | Default false — COI needed for venue |
| coi_received | boolean | Default false — staff checklist only (not auto-linked to documents) |
| delivery_type | text | Nullable — `venue`, `advance_warehouse`, or `marshaling_yard` (CHECK) |
| booth_or_room | text | Nullable — show booth or room number |
| venue_logistics_notes | text | Nullable — dock/elevator/move-in; staff UI + DB; not shown on client portal |

---

## Commercial (quotes & invoicing)

Migrations `0025_search_notify.sql` (search + notify prefs), `0026_commercial_core.sql`, `0027_commercial_client_rls.sql`. Shipped summary: `docs/internal/QUOTES_INVOICES_PLAN.md`.

Tables: `rate_cards`, `rate_card_lines`, `quotes`, `quote_lines`, `quote_versions`, `quote_client_responses`, `invoices`, `invoice_lines`, `invoice_payments`, `client_company_storage_rates` (storage + handling rates; `0037`, handling columns `0038`), `storage_billing_runs` (migration `0037_monthly_storage_billing.sql`). Org columns: quote/invoice prefixes, numbering, tax defaults (`organizations`).

Quote and invoice totals come from `computeCommercialTotals` (`lib/commercial/money.ts`): `discount` lines are negative and are split pro rata between taxable and non-taxable lines before tax. Stored totals are not recalculated once a document is sent.

### `job_locations`
| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| job_id | uuid FK | CASCADE |
| org_id | uuid FK | Denormalized for RLS |
| label | text | |
| address | text | |
| sort_order | int | 0–4, max 5 rows per job |

### `job_inventory_lines`
| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| job_id | uuid FK | |
| org_id | uuid FK | RLS |
| item_type | job_inventory_item_type | |
| client_item_id | uuid | Nullable FK → client_inventory_items |
| org_item_id | uuid | Nullable FK → inventory_items |
| quantity_assigned | int | |
| quantity_loaded | int | default 0 |
| quantity_returned | int | default 0; strike return check-in |
| quantity_missing | int | default 0; strike return check-in |
| quantity_damaged | int | default 0; strike return check-in |
| return_notes | text | optional note per line |
| damage_photo_storage_key | text | R2 object key for damage photo. Northline demo fixtures may store a static `seed/…` path. |
| return_checked_in_at | timestamptz | last return check-in save |

Return counts must be non-negative and `quantity_returned + quantity_missing + quantity_damaged ≤ quantity_loaded` (partial check-in allowed).

### `job_fleet_assignments`
| Column | Type | Notes |
|--------|------|-------|
| job_id | uuid FK | |
| fleet_vehicle_id | uuid FK | |
| org_id | uuid FK | RLS |
| PK | (job_id, fleet_vehicle_id) | |

### `job_assignments`
| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| job_id | uuid FK | |
| org_id | uuid FK | RLS |
| user_id | uuid FK → users | |
| phase | assignment_phase | |
| assigned_role | assignment_role | |
| actual_hours | numeric(6,2) | Nullable; manager-entered actual hours for billing |
| created_at | timestamptz | |
| UNIQUE | (job_id, user_id, phase) | |

---

## Invites

### `invites`
| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| org_id | uuid FK | |
| email | text | |
| token | text UNIQUE | |
| role | org_role | |
| is_staff | boolean | |
| is_manager | boolean | |
| client_company_id | uuid | Nullable |
| expires_at | timestamptz | |
| accepted_at | timestamptz | Nullable |
| created_at | timestamptz | |

### `password_reset_tokens`
| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| org_id | uuid FK | Tenant workspace |
| user_id | uuid FK → users | |
| token | text UNIQUE | Single-use link segment |
| expires_at | timestamptz | Default TTL 1 hour |
| used_at | timestamptz | Nullable; set when password updated |
| created_at | timestamptz | |

### `stripe_processed_events`
| Column | Type | Notes |
|--------|------|-------|
| event_id | text PK | Stripe `evt_…` id; written after successful webhook handling |
| created_at | timestamptz | |

`invoice_payments.stripe_payment_intent_id` has a unique partial index (non-null values) via migration `0029`.

`invoices.amount_paid_cents` is everything collected. It can exceed `total_cents`, or be set on a `void` invoice, when an online payment landed after the invoice was settled or voided (see `lib/commercial/stripe-payment.ts`); that extra is owed back to the client.

A refund is an `invoice_payments` row with a negative `amount_cents` (method `other`); it lowers `amount_paid_cents`. A `paid` invoice stays `paid` after a refund unless the manager says the client still owes it, so `paid` with less than the total collected means part was refunded. Only an invoice with nothing paid can be voided. Voiding deletes its `storage_billing_runs` row and clears `handling_invoice_line_id` on its receipts, so both can be billed again (`lib/commercial/correct-invoice.ts`).

---

## Documents

### `documents`
| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| org_id | uuid FK | RLS |
| job_id | uuid FK | |
| uploaded_by | uuid FK → users | |
| uploader_role | uploader_role | |
| file_name | text | |
| storage_key | text | R2 key |
| file_size_bytes | int | |
| mime_type | text | |
| created_at | timestamptz | |

---

## Availability (M5)

### `availability_requests`
| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| org_id | uuid FK | RLS |
| user_id | uuid FK | |
| start_time | timestamptz | |
| end_time | timestamptz | |
| reason | text | |
| status | availability_status | |
| reviewed_by | uuid | Nullable |
| created_at | timestamptz | |

---

## Activity

### `activity_logs`
| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| org_id | uuid FK | RLS |
| job_id | uuid | Nullable |
| user_id | uuid FK | |
| action | text | Human-readable |
| entity_type | text | |
| entity_id | uuid | |
| metadata | jsonb | |
| is_client_visible | boolean | default false |
| created_at | timestamptz | |

---

## Platform marketing (A3)

### `marketing_leads`
| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| name | text | |
| email | text | |
| company | text | Nullable |
| message | text | Nullable |
| created_at | timestamptz | |

*Not org-scoped — no RLS. Apex `logiparty.com` waitlist / access requests. `id` comes from the form, so a retry updates the same row. Resend notify via `LEADS_NOTIFY_EMAIL`; in production the form shows an error if the notify email can't be sent.*

---

## Platform rate limits

### `rate_limits`
| Column | Type | Notes |
|--------|------|-------|
| key | text PK | HMAC-SHA256 (with `AUTH_SECRET`) of the limit name plus org and email, or IP. Never the raw value |
| count | integer | Tries in the current window |
| expires_at | timestamptz | End of the window; indexed. Expired rows are reused or deleted by later tries |

*Not org-scoped. RLS is on with no policy and `logiparty_app` has no grant, so only the plain `db` client (owner) can use it. Migration: `0043_rate_limits.sql`. Code: `lib/auth/rate-limit.ts`.*

---

## Northline private sandbox

### `northline_sandbox_workspace`
Workspace clock rows on the dedicated Northline sandbox database only. `id = 'default'` is the private shared sandbox; each public try-it visitor copy uses `id` = that instance’s uuid.

| Column | Type | Notes |
|--------|------|-------|
| id | text PK | `default` or public-demo instance id |
| simulated_at | timestamptz | Workspace clock (New York–anchored business time) |
| reset_generation | bigint | Bumped on each successful fixture reset |
| updated_at | timestamptz | |

### `northline_public_demo_instances`
Tracks per-visitor Northline org copies for the public demo deployment.

| Column | Type | Notes |
|--------|------|-------|
| id | text PK | Instance id (matches workspace row id) |
| org_id | uuid FK → organizations | Isolated Northline fixture org (`nlp-…` slug) |
| org_slug | text unique | Tenant slug for Auth.js + RLS |
| last_seen_at | timestamptz | Updated on authenticated requests; cron cleanup |
| created_at | timestamptz | |

Migrations: `0030_northline_sandbox_workspace.sql`, `0031_northline_public_demo_instances.sql`. Inert when sandbox/public-demo hosts are unset.

---

## Lock model (application logic)

| Resource | Locked when | Released when |
|----------|-------------|---------------|
| Inventory units (assigned qty) | Job status `upcoming` or `ready` | `load_out_end` < now OR the job leaves those statuses (`completed`, `cancelled`, …) |
| Fleet vehicle | Assigned to job in `upcoming` or `ready` | Same |

**Conflict rule:** Cannot assign/load more units than `total_quantity - locked_qty_other_jobs`.

**Implementation:** `lib/jobs/lock-window.ts` (`lockActiveConditions`) is shared by inventory and fleet lock queries. Release is evaluated at read/assign time — no separate unlock job required. Writes that take stock or a vehicle (activation, moving an ended live job forward, adding or raising a line, assigning a vehicle) check and write in one batch behind an org-wide advisory lock (`lib/jobs/activation-guard.ts`).

---

## RLS pattern

Every table with `org_id`:

```sql
ALTER TABLE {table} ENABLE ROW LEVEL SECURITY;
CREATE POLICY org_isolation ON {table}
  USING (org_id = current_setting('app.current_org_id', true)::uuid);
```

**Session setup (per request):**

```sql
SELECT set_config('app.current_org_id', '{orgUuid}', true);
```

Job-scoped tables (`job_assignments`, etc.) also enforce app-layer filters for staff (assigned jobs) and clients (company jobs). RLS alone is org-level; role scoping is in `lib/auth/permissions.ts` + queries.

---

## ER diagram (simplified)

```mermaid
erDiagram
  organizations ||--o{ org_memberships : has
  users ||--o{ org_memberships : has
  organizations ||--o{ client_companies : has
  client_companies ||--o{ client_users : has
  users ||--o{ client_users : links
  organizations ||--o{ jobs : has
  client_companies ||--o{ jobs : owns
  jobs ||--o{ job_locations : has
  jobs ||--o{ job_inventory_lines : has
  jobs ||--o{ job_fleet_assignments : has
  jobs ||--o{ job_assignments : has
```
