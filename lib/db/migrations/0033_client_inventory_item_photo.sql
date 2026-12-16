-- WH-ITEM-PHOTO: one optional catalog photo per client inventory item (R2 key only)

ALTER TABLE client_inventory_items
  ADD COLUMN IF NOT EXISTS photo_storage_key TEXT;