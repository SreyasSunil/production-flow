import type { NextConfig } from "next";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// Version and build date are baked in at build time so the About dialog and the console
// signature always show exactly what is deployed. Bump the version in package.json on
// every change (minor for features, patch for fixes).
const { version } = JSON.parse(readFileSync(join(process.cwd(), "package.json"), "utf8")) as {
  version: string;
};

// Browser-side hardening for every page. (A Content-Security-Policy comes later: the theme
// script and Next's inline bootstrap need nonces first.)
const SECURITY_HEADERS = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  // Browsers ignore HSTS over plain http, so this is harmless locally and protective when hosted.
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_APP_VERSION: version,
    NEXT_PUBLIC_BUILD_DATE: new Date().toISOString(),
    // local | demo | live — drives the environment badge and the server's safety checks.
    NEXT_PUBLIC_APP_ENV: process.env.APP_ENV ?? "local",
  },
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  experimental: {
    optimizePackageImports: ["lucide-react", "date-fns", "recharts"],
  },
  eslint: { ignoreDuringBuilds: true },
  typedRoutes: false,
  outputFileTracingIncludes: {
    "/**": ["./node_modules/@electric-sql/pglite/dist/**"],
  },
};

export default nextConfig;
