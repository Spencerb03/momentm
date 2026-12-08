import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Hide the dev-only "N" badge: it covers the mobile bottom nav.
  // Build/runtime errors are still shown during development.
  devIndicators: false,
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
