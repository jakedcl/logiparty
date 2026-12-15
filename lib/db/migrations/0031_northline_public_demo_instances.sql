-- Per-visitor Northline public demo copies (sandbox database only).
-- Relaxes the singleton workspace id so each instance has its own simulated clock.

ALTER TABLE northline_sandbox_workspace
  DROP CONSTRAINT IF EXISTS northline_sandbox_workspace_id_check;

CREATE TABLE IF NOT EXISTS northline_public_demo_instances (
  id text PRIMARY KEY,
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  org_slug text NOT NULL UNIQUE,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS northline_public_demo_instances_last_seen_idx
  ON northline_public_demo_instances (last_seen_at);