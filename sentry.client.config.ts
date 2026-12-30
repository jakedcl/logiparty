import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@/lib/monitoring/sentry-options";
import { getOrgSlugFromHost } from "@/lib/org/subdomain";

Sentry.init(sentryOptions);
const slug = getOrgSlugFromHost(window.location.host);
if (slug) Sentry.setTag("org_slug", slug);

export const captureException = Sentry.captureException;
