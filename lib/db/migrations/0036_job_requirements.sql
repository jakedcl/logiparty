-- JOB-REQ: optional job requirements checklist (COI, delivery type, venue logistics).

ALTER TABLE jobs
  ADD COLUMN IF NOT EXISTS coi_required BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS coi_received BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS delivery_type TEXT,
  ADD COLUMN IF NOT EXISTS booth_or_room TEXT,
  ADD COLUMN IF NOT EXISTS venue_logistics_notes TEXT;

ALTER TABLE jobs
  DROP CONSTRAINT IF EXISTS jobs_delivery_type_check;

ALTER TABLE jobs
  ADD CONSTRAINT jobs_delivery_type_check CHECK (
    delivery_type IS NULL
    OR delivery_type IN ('venue', 'advance_warehouse', 'marshaling_yard')
  );