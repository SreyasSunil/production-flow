import type { NextConfig } from "next";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// Version and build date are baked in at build time so the About dialog and the console
// signature always show exactly what is deployed. Bump the version in package.json on
// every change (minor for features, patch for fixes).
const { version } = JSON.parse(readFileSync(join(process.cwd(), "package.json"), "utf8")) as {
  version: string;
};

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_APP_VERSION: version,
    NEXT_PUBLIC_BUILD_DATE: new Date().toISOString(),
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
