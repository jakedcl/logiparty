-- WH-RECEIVE: inbound receiving log with photos (client inventory)

CREATE TABLE IF NOT EXISTS client_inventory_receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  client_company_id UUID NOT NULL REFERENCES client_companies(id) ON DELETE CASCADE,
  client_inventory_item_id UUID NOT NULL REFERENCES client_inventory_items(id) ON DELETE RESTRICT,
  quantity_received INTEGER NOT NULL CHECK (quantity_received > 0),
  carrier TEXT,
  condition_notes TEXT,
  weight_lbs NUMERIC(10, 2),
  received_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_client_inventory_receipts_org
  ON client_inventory_receipts(org_id);
CREATE INDEX IF NOT EXISTS idx_client_inventory_receipts_company
  ON client_inventory_receipts(client_company_id);
CREATE INDEX IF NOT EXISTS idx_client_inventory_receipts_item
  ON client_inventory_receipts(client_inventory_item_id);
CREATE INDEX IF NOT EXISTS idx_client_inventory_receipts_created
  ON client_inventory_receipts(created_at DESC);

CREATE TABLE IF NOT EXISTS client_inventory_receipt_photos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  receipt_id UUID NOT NULL REFERENCES client_inventory_receipts(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  storage_key TEXT NOT NULL,
  file_size_bytes INTEGER NOT NULL,
  mime_type TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_client_inventory_receipt_photos_receipt
  ON client_inventory_receipt_photos(receipt_id);
CREATE INDEX IF NOT EXISTS idx_client_inventory_receipt_photos_org
  ON client_inventory_receipt_photos(org_id);

ALTER TABLE client_inventory_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE client_inventory_receipt_photos ENABLE ROW LEVEL SECURITY;

CREATE POLICY client_inventory_receipts_isolation ON client_inventory_receipts
  FOR ALL USING (org_id = current_setting('app.current_org_id', true)::uuid);

CREATE POLICY client_inventory_receipt_photos_isolation ON client_inventory_receipt_photos
  FOR ALL USING (org_id = current_setting('app.current_org_id', true)::uuid);

ALTER TABLE client_inventory_receipts FORCE ROW LEVEL SECURITY;
ALTER TABLE client_inventory_receipt_photos FORCE ROW LEVEL SECURITY;

CREATE POLICY client_inventory_receipts_client_scope ON client_inventory_receipts
  AS RESTRICTIVE
  FOR ALL
  USING (
    NOT app_is_client()
    OR client_company_id = app_client_company_id()
  )
  WITH CHECK (
    NOT app_is_client()
    OR client_company_id = app_client_company_id()
  );

CREATE POLICY client_inventory_receipt_photos_client_scope ON client_inventory_receipt_photos
  AS RESTRICTIVE
  FOR ALL
  USING (
    NOT app_is_client()
    OR EXISTS (
      SELECT 1 FROM client_inventory_receipts r
      WHERE r.id = client_inventory_receipt_photos.receipt_id
        AND r.client_company_id = app_client_company_id()
    )
  )
  WITH CHECK (
    NOT app_is_client()
    OR EXISTS (
      SELECT 1 FROM client_inventory_receipts r
      WHERE r.id = client_inventory_receipt_photos.receipt_id
        AND r.client_company_id = app_client_company_id()
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE client_inventory_receipts TO logiparty_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE client_inventory_receipt_photos TO logiparty_app;