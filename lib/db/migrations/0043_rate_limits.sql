-- Shared counters for login, password reset and the public lead form.
-- Platform data, not tenant data: used before anyone is signed in, so no org_id.
-- `key` is a keyed hash (lib/auth/rate-limit.ts); no raw email or IP is stored.

CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rate_limits_expires_at
  ON rate_limits (expires_at);

-- Only the plain `db` client (table owner) uses this table. RLS with no policy,
-- plus undoing the default grant from 0009, keeps tenant sessions out entirely.
ALTER TABLE rate_limits ENABLE ROW LEVEL SECURITY;

DO $body$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'logiparty_app') THEN
    REVOKE ALL ON TABLE rate_limits FROM logiparty_app;
  END IF;
END
$body$;
