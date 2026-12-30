import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  experimental: {
    serverActions: {
      bodySizeLimit: "20mb",
    },
  },
  async headers() {
    const securityHeaders = [
      { key: "X-Frame-Options", value: "DENY" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      {
        // Every subdomain must stay HTTPS-only. No `preload`: it is hard to undo.
        key: "Strict-Transport-Security",
        value: "max-age=63072000; includeSubDomains",
      },
      {
        // Photo uploads use a file input, which this does not affect.
        key: "Permissions-Policy",
        value: "camera=(), microphone=(), geolocation=()",
      },
    ];
    const marketingCache = {
      key: "Cache-Control",
      value: "public, s-maxage=3600, stale-while-revalidate=86400",
    };
    return [
      {
        source: "/",
        headers: [...securityHeaders, marketingCache],
      },
      {
        source: "/demo",
        headers: [...securityHeaders, marketingCache],
      },
      {
        source: "/pricing",
        headers: [...securityHeaders, marketingCache],
      },
      {
        source: "/privacy",
        headers: [...securityHeaders, marketingCache],
      },
      {
        source: "/terms",
        headers: [...securityHeaders, marketingCache],
      },
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};

const canUploadSourceMaps = Boolean(
  process.env.SENTRY_AUTH_TOKEN &&
    process.env.SENTRY_ORG &&
    process.env.SENTRY_PROJECT
);

// Without a DSN the build is plain Next.js.
export default process.env.NEXT_PUBLIC_SENTRY_DSN
  ? withSentryConfig(nextConfig, {
      org: process.env.SENTRY_ORG,
      project: process.env.SENTRY_PROJECT,
      authToken: process.env.SENTRY_AUTH_TOKEN,
      silent: true,
      telemetry: false,
      sourcemaps: {
        upload: canUploadSourceMaps,
        injectDebugIds: canUploadSourceMaps,
      },
      release: { create: canUploadSourceMaps },
      // A Sentry outage must not block a deploy.
      errorHandler: (error) =>
        console.warn("[sentry] source map upload failed:", error.message),
      // Errors only, so leave tracing out of the bundles.
      bundleSizeOptimizations: {
        excludeTracing: true,
        excludeDebugStatements: true,
      },
      buildTimeInstrumentation: false,
      routeManifestInjection: false,
    })
  : nextConfig;
