-- WH-RETURN: strike return check-in counts per job inventory line.

ALTER TABLE job_inventory_lines
  ADD COLUMN IF NOT EXISTS quantity_returned INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS quantity_missing INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS quantity_damaged INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS return_notes TEXT,
  ADD COLUMN IF NOT EXISTS damage_photo_storage_key TEXT,
  ADD COLUMN IF NOT EXISTS return_checked_in_at TIMESTAMPTZ;

ALTER TABLE job_inventory_lines
  DROP CONSTRAINT IF EXISTS job_inventory_lines_return_counts;

ALTER TABLE job_inventory_lines
  ADD CONSTRAINT job_inventory_lines_return_counts CHECK (
    quantity_returned >= 0
    AND quantity_missing >= 0
    AND quantity_damaged >= 0
    AND quantity_returned + quantity_missing + quantity_damaged <= quantity_loaded
  );