-- Each workspace has its own time zone (IANA name, e.g. America/Los_Angeles).
-- Job times stay stored as instants; the zone only decides how typed times are
-- read and how times and "today" are shown. Existing workspaces stay in New
-- York. Run before deploying the code that uses it: the app selects this
-- column on every signed-in page. The code before it ignores the column.
ALTER TABLE organizations
  ADD COLUMN IF NOT EXISTS time_zone text NOT NULL DEFAULT 'America/New_York';
