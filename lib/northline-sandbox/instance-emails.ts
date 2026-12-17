/** Canonical fixture emails used by the Northline seed and sandbox personas. */
export const NORTHLINE_FIXTURE_EMAILS = [
  "riley@northline.test",
  "morgan@northline.test",
  "dana@northline.test",
  "chris@northline.test",
  "pat@northline.test",
  "jamie@northline.test",
  "alex@summit.test",
  "jordan@summit.test",
  "sam@harbor.test",
  "nina@metroevents.test",
  "omar@metroevents.test",
  "tessa@luna.test",
  "marco@vantage.test",
  "priya@brightline.test",
] as const;

const INSTANCE_EMAIL_RE = /^(.+)\.([a-z0-9]{8,32})@(.+)$/i;

/** Unique per-instance mailbox while keeping the same local part readable in the UI. */
export function instanceScopedEmail(baseEmail: string, instanceId: string): string {
  const norm = baseEmail.trim().toLowerCase();
  const at = norm.indexOf("@");
  if (at < 1) throw new Error("Invalid email");
  const local = norm.slice(0, at);
  const domain = norm.slice(at + 1);
  return `${local}.${instanceId}@${domain}`;
}

export function parseInstanceIdFromEmail(email: string): string | null {
  const norm = email.trim().toLowerCase();
  const match = INSTANCE_EMAIL_RE.exec(norm);
  return match ? match[2] : null;
}

export function canonicalFixtureEmail(email: string): string | null {
  const norm = email.trim().toLowerCase();
  const instanceId = parseInstanceIdFromEmail(norm);
  if (!instanceId) {
    return NORTHLINE_FIXTURE_EMAILS.includes(norm as (typeof NORTHLINE_FIXTURE_EMAILS)[number])
      ? norm
      : null;
  }
  const at = norm.indexOf("@");
  const local = norm.slice(0, at);
  const domain = norm.slice(at + 1);
  const baseLocal = local.slice(0, -(instanceId.length + 1));
  const base = `${baseLocal}@${domain}`;
  return NORTHLINE_FIXTURE_EMAILS.includes(base as (typeof NORTHLINE_FIXTURE_EMAILS)[number])
    ? base
    : null;
}