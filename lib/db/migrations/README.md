# Database migrations

Run SQL files in order against your Neon database:

```bash
npm run db:migrate:sql
```

| File | Milestone |
|------|-----------|
| `0000_m0_core.sql` | orgs, users, memberships |
| `0001_m0_rls.sql` | RLS spike |
| `0002_m1_onboarding.sql` | invites, clients, tags |
| `0003_auth_org_read.sql` | auth org read |
| `0004_public_invite_read.sql` | invite token read |
| `0005_m2_org_inventory.sql` | org inventory catalog |
| `0006_m2_client_inventory.sql` | client inventory catalog |
| `0007_m2_fleet.sql` | fleet vehicles catalog |
| `0008_m2_tools.sql` | tools catalog |
| `0009_m2_catalog_rls_role.sql` | app role so catalog RLS applies |
| `0010_m2_activity_logs.sql` | activity_logs + RLS |
| `0011_m3_jobs.sql` | jobs table + job_status enum |
| `0012_m3_job_locations.sql` | job locations (max 5) |
| `0013_m3_job_inventory.sql` | job inventory lines |
| `0014_m3_job_fleet.sql` | job fleet assignments |
| `0015_m3_job_assignments.sql` | job crew assignments |
| `0016_m4_documents.sql` | job documents (R2 metadata) |
| `0017_m5_availability.sql` | availability_requests |
| `0018_a3_marketing_leads.sql` | apex marketing / waitlist leads |
| `0019_m6_org_billing.sql` | org Stripe billing columns (soft status) |
| `0020_job_status_denied.sql` | job_status enum + `denied` (reject portal draft) |
| `0021_client_inventory_requests.sql` | portal inventory change requests (add/qty/remove) |
| `0022_client_notes.sql` | client → tenant general notes (one-way, unread via `read_at`) |
| `0023_drop_warehouses.sql` | drop unused warehouse columns |
| `0024_client_isolation_rls.sql` | client-company RLS on top of org isolation |
| `0025_search_notify.sql` | global search + membership notify prefs (PR #61) |
| `0026_commercial_core.sql` | quotes, invoices, rate cards, org commercial columns |
| `0027_commercial_client_rls.sql` | commercial RLS for client portal |
| `0043_rate_limits.sql` | shared login / reset / lead form counters |
| `0044_job_status_cancelled.sql` | job_status enum + `cancelled`; run before deploying the code that uses it |
| `0045_org_time_zone.sql` | organizations.time_zone; run before deploying the code that uses it |
| `0046_foreign_key_indexes.sql` | indexes on foreign keys that had none; any order with the code |

Then seed (optional):

```bash
npm run db:seed
```
