-- BILL-STORAGE: per-client storage rates and idempotent monthly draft invoice runs.

CREATE TABLE IF NOT EXISTS client_company_storage_rates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  client_company_id UUID NOT NULL REFERENCES client_companies(id) ON DELETE CASCADE,
  monthly_flat_cents INTEGER NOT NULL DEFAULT 0 CHECK (monthly_flat_cents >= 0),
  monthly_per_unit_cents INTEGER NOT NULL DEFAULT 0 CHECK (monthly_per_unit_cents >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (org_id, client_company_id)
);

CREATE INDEX IF NOT EXISTS idx_client_company_storage_rates_org
  ON client_company_storage_rates(org_id);

CREATE TABLE IF NOT EXISTS storage_billing_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  client_company_id UUID NOT NULL REFERENCES client_companies(id) ON DELETE CASCADE,
  storage_billing_month TEXT NOT NULL CHECK (storage_billing_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE RESTRICT,
  created_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (org_id, client_company_id, storage_billing_month)
);

CREATE INDEX IF NOT EXISTS idx_storage_billing_runs_org
  ON storage_billing_runs(org_id);
CREATE INDEX IF NOT EXISTS idx_storage_billing_runs_invoice
  ON storage_billing_runs(invoice_id);

ALTER TABLE client_company_storage_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE storage_billing_runs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS client_company_storage_rates_isolation ON client_company_storage_rates;
CREATE POLICY client_company_storage_rates_isolation ON client_company_storage_rates
  FOR ALL USING (org_id = current_setting('app.current_org_id', true)::uuid);

DROP POLICY IF EXISTS storage_billing_runs_isolation ON storage_billing_runs;
CREATE POLICY storage_billing_runs_isolation ON storage_billing_runs
  FOR ALL USING (org_id = current_setting('app.current_org_id', true)::uuid);

ALTER TABLE client_company_storage_rates FORCE ROW LEVEL SECURITY;
ALTER TABLE storage_billing_runs FORCE ROW LEVEL SECURITY;

DO $body$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'logiparty_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
      client_company_storage_rates,
      storage_billing_runs
    TO logiparty_app;
  END IF;
END
$body$;