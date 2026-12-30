import {
  getNorthlineSandboxOrigin,
  getRootDomain,
  isNorthlinePublicDemoHost,
} from "@/lib/org/subdomain";
import { getRequestOrigin } from "@/lib/auth/request-origin";

/**
 * Where to send a signed-in user after auth. Someone who works here and is also
 * a client contact starts in the dashboard; the account menu links to the portal.
 */
export function postAuthPath(user: {
  isOrgAdmin?: unknown;
  isManager?: unknown;
  isStaff?: unknown;
  isClient?: unknown;
}): "/portal" | "/dashboard" {
  const internal = user.isOrgAdmin || user.isManager || user.isStaff;
  return user.isClient && !internal ? "/portal" : "/dashboard";
}

/** Where to send someone whose session no longer works. */
export function signedOutPath(headersList: Headers): "/demo/launch" | "/login" {
  const hostname = (headersList.get("host") ?? "").split(":")[0].toLowerCase();
  return isNorthlinePublicDemoHost(hostname) ? "/demo/launch" : "/login";
}

/** Absolute redirect URL on the same host as the incoming request. */
export function absoluteRedirectUrl(
  headersList: Headers,
  path: string
): string {
  const origin = getRequestOrigin(headersList);
  return `${origin}${path.startsWith("/") ? path : `/${path}`}`;
}

function isAllowedRedirectHost(hostname: string): boolean {
  const root = getRootDomain();
  const host = hostname.toLowerCase();
  return (
    host === root ||
    host === `www.${root}` ||
    host.endsWith(`.${root}`) ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host === "127.0.0.1"
  );
}

/**
 * Auth.js redirect callback — allow tenant subdomains, not just AUTH_URL apex.
 * Relative paths still fall back to baseUrl; callers should pass absolute URLs.
 */
export function authRedirectCallback({
  url,
  baseUrl,
}: {
  url: string;
  baseUrl: string;
}): string {
  // In the sandbox, fall back to the sandbox origin, never AUTH_URL (prod apex).
  const sandboxOrigin = getNorthlineSandboxOrigin();
  const fallback = sandboxOrigin ?? baseUrl;

  if (url.startsWith("/")) return `${fallback}${url}`;

  try {
    const parsed = new URL(url);
    if (sandboxOrigin) {
      return parsed.origin === sandboxOrigin ? url : fallback;
    }
    if (isAllowedRedirectHost(parsed.hostname)) return url;
  } catch {
    // ignore invalid URLs
  }

  return fallback;
}
