# DECISIONS.md — Locked v1 defaults

Ambiguous product choices resolved here. These stand unless changed here.

| # | Question | Decision | Rationale |
|---|----------|----------|-----------|
| D1 | Manual Ready override? | **Yes** — managers can set `ready` without auto-rules | Night-before ops flexibility |
| D2 | Min fleet for auto-ready? | **≥1** `job_fleet_assignments` row | User specified trucks in ready rules |
| D3 | Loaded granularity? | Per-line `quantity_loaded` int | Same as school staged qty |
| D4 | Client edit draft? | **Yes, until answered** (was: defer). Anyone at the client company can edit a request that company sent in while it is a draft: name, job times, on-site contact, details. Not drafts the team made, and not ones from a quote. Refused if the job changed since the page was opened; managers are emailed what changed | Clients had to phone in every typo |
| D5 | Cancelled job status (upcoming/ready)? | **`cancelled` status** (was: defer, use `completed` + notes). Managers cancel an upcoming or ready job with an optional reason; locks release at once and assigned crew and the client’s contacts are emailed (only crew get the reason). **Refused while any units are loaded or out.** **No reopening** — Duplicate the job instead | A called-off job is neither finished nor rejected. Blocking on goods out keeps stock counts honest; reopening would need every availability check again, which Duplicate + accept already does |
| D5b | Deny portal draft? | **`denied` status** — manager rejects client request; client sees denied (not soft-delete) | D4 “rejects”; distinct from D5 cancelled |
| D6 | Realtime updates? | **Defer** — page refresh OK | M5+ |
| D7 | Local subdomain dev | `/etc/hosts` → `nydac.localhost` + port 3000 | See README |
| D8 | Logiparty visible to staff? | **No** except optional help footer | White-label positioning |
| D9 | Multi-org per user? | **No** | v1 simplicity |
| D10 | Manager in crew picker? | Only if `is_staff = true` on membership | Dual manager+staff allowed |
| D11 | Job lead vs Lead role | `job_lead_user_id` on job + optional `Lead` assignment | Display "who to ask" |
| D12 | Custom domain per org? | **Post-pilot** (M6) | Subdomain first |
| D13 | Stripe billing? | **Optional Stripe scaffold** (Checkout + portal + webhook); soft `billing_status` only — **no hard lockout** in pilot. Manual invoices still fine until keys exist. | Plug-and-play like Resend/R2; self-serve org signup stays later (M6) |
| D14 | Document retention | **Defer** hard immutability | Soft delete rules in M5+ |
| D15 | Auth method v1 | Email + password via NextAuth | SSO later |
| D16 | Org onboarding v1 | Manual seed + invite for pilot; self-serve later | ~5 orgs year one |
| D17 | Separate tools catalog? | **No** — unified into `inventory_items` ("Our inventory" / Equipment tab) | Dollies, hand tools, and general gear share one catalog; simpler ops and job assignment |
| D18 | Client → tenant general notes? | **One-way v1** — optional subject + body; unread via `read_at`; managers/OrgAdmins see in Notifications; no threading | Thin inbox; not job/SKU scoped |
| D19 | Org warehouses / item locations? | **Defer** — nice-to-know, not required for v1 | Adds schema + filter UI without enough ops value yet |
| D20 | Inventory IA? | **One nav item** Inventory with tabs Client \| Equipment \| Fleet; deep-link `?tab=` | Same house, three rooms |
| D21 | Who sees Fleet? | **All staff** (OrgAdmin / Manager / Staff) can **view**; only Manager / OrgAdmin **Add / Edit / Delete**. Clients stay portal-only (no staff Fleet). | Jake: everyone can see trucks; mutate stays managers |

---

## Resolved open questions

| # | Question | Decision | Rationale |
|---|----------|----------|-----------|
| O2 | Tools on job lines or catalog only? | **Deprecated separate `tools` table** — use our inventory | Hand tools tracked like dollies in `inventory_items`; assign via `job_inventory_lines` with `item_type = org` |

---

## Open questions (update when decided)

| # | Question | Status |
|---|----------|--------|
| O1 | Assign managers to staff (reporting line)? | TBD — not MVP |
| O3 | Minimum crew count beyond 1+1 phases? | At least 1 LoadIn + 1 LoadOut assignment |

*Last updated: 2026-12-30 (D5 cancelled status). Before that: 2026-08-20 (D21 fleet view-all staff; D20 Inventory IA).*
