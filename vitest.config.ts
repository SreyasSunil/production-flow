import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    env: {
      // Force the embedded in-memory database and a deterministic auth secret.
      PGLITE_DATA_DIR: "memory://",
      AUTH_SECRET: "productionflow-test-secret",
      DATABASE_URL: "",
    },
    testTimeout: 60_000,
    hookTimeout: 60_000,
    pool: "forks",
  },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
});
