import type { ExhaustiveDataCollection } from "@sentry/nextjs";
import { scrubEvent } from "@/lib/monitoring/scrub";

/** Public by design (it only allows sending). Unset = Sentry never starts. */
export const SENTRY_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN;

/** Release-health pings: one request per visit, not errors. */
const SESSION_INTEGRATIONS = ["BrowserSession", "ProcessSession"];

/** Errors only. No tracing, replay, logs or personal data. */
export const sentryOptions = {
  dsn: SENTRY_DSN,
  // v11 collects everything unless told otherwise. The type makes the build
  // fail if an SDK update adds a category we haven't decided on.
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpHeaders: { request: false, response: false },
    httpBodies: [],
    urlQueryParams: false,
    graphQL: { document: false, variables: false },
    genAI: { inputs: false, outputs: false },
    mcp: { inputs: false, outputs: false },
    databaseQueryData: false,
    queues: false,
    hostName: false,
    stackFrameVariables: false,
    frameContextLines: 5,
  } satisfies ExhaustiveDataCollection,
  maxBreadcrumbs: 0,
  // Don't add trace headers to calls to Neon, Stripe, Resend or R2.
  tracePropagationTargets: [],
  integrations: <T extends { name: string }>(defaults: T[]) =>
    defaults.filter(({ name }) => !SESSION_INTEGRATIONS.includes(name)),
  beforeSend: scrubEvent,
};
