# Quotes & invoicing — shipped (2026-10)

**Status:** On `main`. Migrations `0026_commercial_core`, `0027_commercial_client_rls` (plus `0025_search_notify` for search/notify prefs).

**What shipped**

- Staff **Quotes** and **Invoices** under `/dashboard/quotes`, `/dashboard/invoices`; commercial settings at `/dashboard/settings/commercial`.
- Portal **Quotes** (approve/decline) and **Invoices** list; PDFs in R2 via `lib/pdf/commercial-pdf.ts`.
- Rate cards, line items, convert approved quote → job, Stripe Payment Link when keys exist.
- Schema and columns: `docs/SCHEMA.md` (commercial tables section).

**Still open (see ROADMAP / MASTER_PLAN)**

- Accounting CSV export and QBO/Xero OAuth (P2b / `DATA-INVOICE-EXPORT` in `docs/internal/MASTER_PLAN.md`).
- Resend domain + invite delivery (**B3**).

**Shipped since original “Still open” list (verify on `main`):** tax settings UI at `/dashboard/settings/commercial`; `emailQuoteSent` / `emailInvoiceSent` on send; `quotes.deposit_cents`; `reviseQuote` for sent/declined/expired quotes.

**Removed:** The long pre-ship design doc; this file is the archive pointer only.
