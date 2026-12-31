import { listNorthlineFixtureDomains } from "@/lib/demo/northline-fixture-mailboxes";
import { parseInstanceIdFromEmail } from "@/lib/northline-sandbox/instance-emails";

/**
 * Public-looking domains for the Northline fixture. Keys must cover every
 * `.test` domain the seed writes — see display-email.test.ts.
 */
export const FIXTURE_DOMAIN_DISPLAY: Record<string, string> = {
  "northline.test": "northlinelogistics.com",
  "summit.test": "summitbrands.com",
  "harbor.test": "harborco.nyc",
  "metroevents.test": "metroevents.nyc",
  "luna.test": "lunahospitality.nyc",
  "vantage.test": "vantagexp.com",
  "brightline.test": "brightline.co",
  "pier17.test": "pier17events.nyc",
  "capitol.test": "capitolcollective.com",
  "riverside.test": "riversideattractions.com",
  "atlasbrand.test": "atlasbrandworks.com",
};

const FIXTURE_DOMAINS = new Set(listNorthlineFixtureDomains());

function stripInstanceSuffix(local: string, email: string): string {
  const instanceId = parseInstanceIdFromEmail(email);
  if (!instanceId) return local;
  const suffix = `.${instanceId}`;
  if (!local.toLowerCase().endsWith(suffix.toLowerCase())) return local;
  return local.slice(0, -suffix.length);
}

/**
 * Human-readable mailbox for demo UI (crew, team, invites display).
 * Database emails stay unique (including per-instance `.{id}` suffixes).
 */
export function displayEmailForUi(email: string): string {
  const trimmed = email.trim();
  const at = trimmed.indexOf("@");
  if (at < 1) return trimmed;
  const local = trimmed.slice(0, at);
  const domain = trimmed.slice(at + 1).toLowerCase();
  const mapped = FIXTURE_DOMAIN_DISPLAY[domain];
  if (!mapped || !FIXTURE_DOMAINS.has(domain)) return trimmed;
  return `${stripInstanceSuffix(local, trimmed)}@${mapped}`;
}
