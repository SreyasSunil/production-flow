import path from "node:path";
import { mkdirSync } from "node:fs";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { sql } from "drizzle-orm";
import * as schema from "./schema";
import { assertServerConfig } from "../config";

export type AppDatabase = NodePgDatabase<typeof schema> & {
  $client?: unknown;
};

type DbGlobal = {
  __crewflowDb?: Promise<AppDatabase>;
};

const globalForDb = globalThis as unknown as DbGlobal;

const migrationsFolder = path.join(process.cwd(), "drizzle");

/**
 * The assignment history and audit logs are append-only by contract AND by
 * database trigger. This is applied on every boot so that both the embedded
 * database and a managed PostgreSQL instance are protected identically.
 */
const IMMUTABILITY_STATEMENTS = [
  `CREATE OR REPLACE FUNCTION pf_block_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Immutable table %: % is not permitted', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'restrict_violation';
END;
$$ LANGUAGE plpgsql;`,
  `DROP TRIGGER IF EXISTS pf_assignment_events_immutable ON assignment_change_events;`,
  `CREATE TRIGGER pf_assignment_events_immutable
  BEFORE UPDATE OR DELETE ON assignment_change_events
  FOR EACH ROW EXECUTE FUNCTION pf_block_mutation();`,
  `DROP TRIGGER IF EXISTS pf_audit_logs_immutable ON audit_logs;`,
  `CREATE TRIGGER pf_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION pf_block_mutation();`,
];

async function applyPostMigrations(db: AppDatabase) {
  for (const statement of IMMUTABILITY_STATEMENTS) {
    try {
      await db.execute(sql.raw(statement));
    } catch (error) {
      console.warn("[db] Immutability guard failed:", (error as Error).message);
    }
  }
}

async function createDatabase(): Promise<AppDatabase> {
  // Demo and live must never start on the embedded database or a placeholder secret.
  assertServerConfig();
  const connectionString = process.env.DATABASE_URL?.trim();

  if (connectionString) {
    const [{ Pool }, { drizzle }, { migrate }] = await Promise.all([
      import("pg"),
      import("drizzle-orm/node-postgres"),
      import("drizzle-orm/node-postgres/migrator"),
    ]);
    const pool = new Pool({
      connectionString,
      max: Number(process.env.DATABASE_POOL_MAX ?? 10),
      idleTimeoutMillis: 30_000,
    });
    const db = drizzle(pool, { schema });
    await migrate(db, { migrationsFolder });
    const appDb = db as unknown as AppDatabase;
    appDb.$client = pool;
    await applyPostMigrations(appDb);
    return appDb;
  }

  // Embedded, file-backed PostgreSQL (WASM) — zero external services.
  const [{ PGlite }, { drizzle }, { migrate }] = await Promise.all([
    import("@electric-sql/pglite"),
    import("drizzle-orm/pglite"),
    import("drizzle-orm/pglite/migrator"),
  ]);
  const dataDir = process.env.PGLITE_DATA_DIR?.trim() || "./data/crewflow";
  const location = dataDir === "memory://" ? "memory://" : path.resolve(process.cwd(), dataDir);
  if (location !== "memory://") mkdirSync(path.dirname(location), { recursive: true });
  const client = new PGlite(location);
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder });
  const appDb = db as unknown as AppDatabase;
  appDb.$client = client;
  await applyPostMigrations(appDb);
  return appDb;
}

export function getDb(): Promise<AppDatabase> {
  if (!globalForDb.__crewflowDb) {
    globalForDb.__crewflowDb = createDatabase().catch((error) => {
      globalForDb.__crewflowDb = undefined;
      throw error;
    });
  }
  return globalForDb.__crewflowDb;
}

/** Fresh database handle for scripts/tests (bypasses the process cache). */
export async function createStandaloneDb(): Promise<{
  db: AppDatabase;
  close: () => Promise<void>;
}> {
  const db = await createDatabase();
  return {
    db,
    close: async () => {
      const client = db.$client as { end?: () => Promise<void>; close?: () => Promise<void> };
      await client?.end?.();
      await client?.close?.();
    },
  };
}
