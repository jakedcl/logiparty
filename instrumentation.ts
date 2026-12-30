import type { Instrumentation } from "next";
import { SENTRY_DSN } from "@/lib/monitoring/sentry-options";
import { getOrgSlugFromHost } from "@/lib/org/subdomain";

export async function register() {
  if (SENTRY_DSN && process.env.NEXT_RUNTIME === "nodejs") {
    await import("./sentry.server.config");
  }
}

/** Server components, route handlers, server actions and the proxy. */
export const onRequestError: Instrumentation.onRequestError = async (
  error,
  request,
  context
) => {
  if (!SENTRY_DSN) return;
  const Sentry = await import("@sentry/nextjs");
  Sentry.withScope((scope) => {
    const slug = getOrgSlugFromHost(String(request.headers.host ?? ""));
    if (slug) scope.setTag("org_slug", slug);
    Sentry.captureRequestError(error, request, context);
  });
};
