import { canonicalFixtureEmail } from "@/lib/northline-sandbox/instance-emails";

const FIXTURE_DOMAIN_DISPLAY: Record<string, string> = {
  "northline.test": "northlinelogistics.com",
  "summit.test": "summitbrands.com",
  "harbor.test": "harborco.nyc",
  "metroevents.test": "metroevents.nyc",
  "luna.test": "lunahospitality.nyc",
  "vantage.test": "vantagexp.com",
  "brightline.test": "brightline.co",
};

/**
 * Human-readable mailbox for demo UI (crew, team, invites display).
 * Database emails stay unique (including per-instance `.{id}` suffixes).
 */
export function displayEmailForUi(email: string): string {
  const trimmed = email.trim();
  const canonical = canonicalFixtureEmail(trimmed) ?? trimmed.toLowerCase();
  const at = canonical.indexOf("@");
  if (at < 1) return trimmed;
  const local = canonical.slice(0, at);
  const domain = canonical.slice(at + 1);
  const mapped = FIXTURE_DOMAIN_DISPLAY[domain];
  if (!mapped) return trimmed;
  return `${local}@${mapped}`;
}