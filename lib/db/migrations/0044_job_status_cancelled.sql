-- Add `cancelled` for upcoming/ready jobs that are called off (DECISIONS D5).
-- Distinct from `denied` (portal request rejected) and `completed` (it ran).
-- Run before deploying the code that uses it. A new enum value can't be used in
-- the transaction that adds it, so keep this file to this one statement.
ALTER TYPE job_status ADD VALUE IF NOT EXISTS 'cancelled';
