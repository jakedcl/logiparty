-- CREW-HOURS: optional actual hours per crew assignment for billing (manager-entered).

ALTER TABLE job_assignments
  ADD COLUMN IF NOT EXISTS actual_hours NUMERIC(6, 2);

DO $body$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'job_assignments_actual_hours_range'
  ) THEN
    ALTER TABLE job_assignments
      ADD CONSTRAINT job_assignments_actual_hours_range
      CHECK (
        actual_hours IS NULL
        OR (actual_hours >= 0 AND actual_hours <= 999.99)
      );
  END IF;
END
$body$;