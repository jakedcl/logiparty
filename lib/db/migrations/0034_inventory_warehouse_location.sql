-- WH-LOCATION: optional free-text warehouse location on catalog lines.

ALTER TABLE client_inventory_items
  ADD COLUMN IF NOT EXISTS warehouse_location TEXT;

ALTER TABLE inventory_items
  ADD COLUMN IF NOT EXISTS warehouse_location TEXT;