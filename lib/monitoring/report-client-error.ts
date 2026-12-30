/**
 * Browser-side Sentry, loaded on demand: the SDK is about 75 kB gzipped, so it
 * stays out of the page bundle and is never fetched without a DSN.
 */
const loadSentry = () => import("@/sentry.client.config");

export function startClientMonitoring(): void {
  if (process.env.NEXT_PUBLIC_SENTRY_DSN) loadSentry().catch(() => {});
}

export function reportClientError(error: unknown): void {
  if (process.env.NEXT_PUBLIC_SENTRY_DSN) {
    loadSentry()
      .then(({ captureException }) => captureException(error))
      .catch(() => {});
  }
}
