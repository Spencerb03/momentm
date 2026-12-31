import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Hide the dev-only "N" badge: it covers the mobile bottom nav.
  // Build/runtime errors are still shown during development.
  devIndicators: false,
  outputFileTracingIncludes: { "/api/push-test": ["./.preview-vapid.json"] },
  env: { NEXT_PUBLIC_APP_BUILD: process.env.VERCEL_GIT_COMMIT_SHA || "local" },
  async headers() {
    return [{
      source: "/sw.js",
      headers: [
        { key: "Cache-Control", value: "no-store, must-revalidate" },
        { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Momentm-Build", value: process.env.VERCEL_GIT_COMMIT_SHA || "local" },
      ],
    }];
  },
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // Pages wait for sign-in (checked in the browser) before rendering, so
    // Next's dev-time "instant navigation" check would flag every page.
    // Only validate pages that opt in with `export const instant = true`.
    instantInsights: { validationLevel: "manual-warning" },
  },
};

export default nextConfig;
