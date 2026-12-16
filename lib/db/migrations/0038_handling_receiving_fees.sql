-- BILL-HANDLING: per-client handling rates (on storage rate row) and receipt → draft invoice line tracking.

ALTER TABLE client_company_storage_rates
  ADD COLUMN IF NOT EXISTS handling_per_receipt_cents INTEGER NOT NULL DEFAULT 0;

ALTER TABLE client_company_storage_rates
  ADD COLUMN IF NOT EXISTS handling_per_piece_cents INTEGER NOT NULL DEFAULT 0;

DO $body$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'client_company_storage_rates_handling_per_receipt_nonneg'
  ) THEN
    ALTER TABLE client_company_storage_rates
      ADD CONSTRAINT client_company_storage_rates_handling_per_receipt_nonneg
      CHECK (handling_per_receipt_cents >= 0);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'client_company_storage_rates_handling_per_piece_nonneg'
  ) THEN
    ALTER TABLE client_company_storage_rates
      ADD CONSTRAINT client_company_storage_rates_handling_per_piece_nonneg
      CHECK (handling_per_piece_cents >= 0);
  END IF;
END
$body$;

ALTER TABLE client_inventory_receipts
  ADD COLUMN IF NOT EXISTS handling_invoice_line_id UUID
    REFERENCES invoice_lines(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_client_inventory_receipts_handling_line
  ON client_inventory_receipts(handling_invoice_line_id)
  WHERE handling_invoice_line_id IS NOT NULL;