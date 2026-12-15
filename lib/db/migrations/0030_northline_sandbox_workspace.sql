-- Northline private sandbox: one shared workspace clock + reset generation (singleton).
-- Apply only on the dedicated sandbox database, not production multi-tenant Neon.

CREATE TABLE IF NOT EXISTS northline_sandbox_workspace (
  id text PRIMARY KEY CHECK (id = 'default'),
  simulated_at timestamptz NOT NULL,
  reset_generation bigint NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO northline_sandbox_workspace (id, simulated_at, reset_generation)
VALUES ('default', '2026-11-09T14:00:00.000Z'::timestamptz, 1)
ON CONFLICT (id) DO NOTHING;