import { createRequire } from "node:module";
import createNextIntlPlugin from "next-intl/plugin";

import { apiPrefixRewrites, fundamentalsJsonRewrites, studyApiRewrites } from "./api-proxy-rewrites.mjs";

const { withSentryConfig } = createRequire(import.meta.url)("@sentry/nextjs/config");
const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

/** Public path when served behind labs.borderlesscoding.com (or similar). */
const BASE_PATH = "/career-forge";

/** @type {import('next').NextConfig} */
const nextConfig = {
  basePath: BASE_PATH,
  env: {
    // Same-origin fetch("/diagnosis/...") must include basePath; Link/router already do.
    NEXT_PUBLIC_BASE_PATH: BASE_PATH,
  },
  output: "standalone",
  experimental: {
    // Next 14 loads src/instrumentation.ts only when this hook is on.
    instrumentationHook: true,
    // Labs same-origin `/forge/:id/stream` is rewritten through Next's http-proxy
    // (default 30s). Planner/eval can be idle longer than that between SSE events.
    proxyTimeout: 60 * 60 * 1000,
  },
  async redirects() {
    // CAR-56 / CAR-52: Premium B is now App Router `/welcome`; old bake-off URL → canonical.
    return [
      {
        source: "/welcome/premium-b",
        destination: "/welcome",
        permanent: true,
      },
      {
        source: "/welcome/premium-b/",
        destination: "/welcome",
        permanent: true,
      },
    ];
  },
  async rewrites() {
    // Must be available at `next build` (Docker builder). Runtime-only compose
    // env is too late — empty rewrites → /career-forge/health 404 on Labs.
    const internal = (
      process.env.API_INTERNAL_URL?.trim() || "http://backend:8000"
    ).replace(/\/$/, "");

    return {
      // CAR-41: Premium A bake-off clone — before App Router.
      // Premium B rewrite removed (CAR-56); redirect → /welcome instead.
      beforeFiles: [
        {
          source: "/welcome/premium-a",
          destination: "/premium-landings/a.html",
        },
        {
          source: "/welcome/premium-a/",
          destination: "/premium-landings/a.html",
        },
      ],
      afterFiles: [
        // `/reference` is an App Router page; proxy only its learner allowlist API child.
        {
          source: "/reference/embed-hosts",
          destination: `${internal}/reference/embed-hosts`,
        },
        // `/learn/[skillId]` is an App Router page; proxy only the content child.
        {
          source: "/learn/:skillId/content",
          destination: `${internal}/learn/:skillId/content`,
        },
        // `/fundamentals/[goalId]` is the page. Proxy the catalog and the guide JSON only.
        ...fundamentalsJsonRewrites(internal),
        ...studyApiRewrites(internal),
        // Exact prefix roots first — POST /forge, POST /validation, etc. do not match /:path*
        ...apiPrefixRewrites(internal),
        // Exact health check (footer badge).
        {
          source: "/health",
          destination: `${internal}/health`,
        },
      ],
    };
  },
};

export default withSentryConfig(withNextIntl(nextConfig), {
  org: "borderless-ct",
  project: "career-forge-frontend",
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  widenClientFileUpload: true,
  sourcemaps: {
    deleteSourcemapsAfterUpload: true,
  },
  // Ad-blocker tunnel. basePath prefixes this to /career-forge/sentry-tunnel.
  tunnelRoute: "/sentry-tunnel",
});
