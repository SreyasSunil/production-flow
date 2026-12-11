import "dotenv/config";
import { sql } from "drizzle-orm";
import { createStandaloneDb } from "../src/server/db/client";
import { assertSeedAllowed } from "./env-guard";

/**
 * Truncates every application table (keeping the schema) and, unless
 * `--no-seed` is passed, re-runs the workspace seed so the database returns to a
 * known, empty production-team state.
 *
 *   npm run db:reset            # wipe + reseed workspace
 *   npx tsx scripts/reset.ts --no-seed
 */
async function truncateAll() {
  const { db, close } = await createStandaloneDb();

  // Discover the application tables (skip Drizzle's migration bookkeeping).
  const result = await db.execute<{ tablename: string }>(
    sql`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '__drizzle_migrations'`,
  );
  const tables = result.rows.map((row) => row.tablename);
  if (!tables.length) {
    console.warn("[reset] no application tables found — run `npm run db:migrate` first.");
    await close();
    return;
  }

  const qualified = tables.map((table) => `"public"."${table}"`).join(", ");
  console.log(`[reset] truncating ${tables.length} tables…`);
  await db.execute(sql.raw(`TRUNCATE TABLE ${qualified} RESTART IDENTITY CASCADE;`));
  console.log("[reset] all application data removed.");

  await close();
}

async function main() {
  // Wiping data is never allowed on Live, whatever flags are passed.
  assertSeedAllowed("reset");
  await truncateAll();
  if (!process.argv.includes("--no-seed")) {
    const { execSync } = await import("node:child_process");
    console.log("[reset] reseeding workspace…");
    execSync("npx tsx scripts/seed.ts", { stdio: "inherit" });
  }
  process.exit(0);
}

main().catch((error) => {
  console.error("[reset] failed:", error);
  process.exit(1);
});
