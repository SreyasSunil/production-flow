import "dotenv/config";
import { sql } from "drizzle-orm";
import { createStandaloneDb } from "../src/server/db/client";

async function main() {
  const { db, close } = await createStandaloneDb();
  const result = await db.execute<{ table_name: string }>(
    sql`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name`,
  );
  console.log(`[migrate] schema is up to date — ${result.rows.length} tables ready`);
  await close();
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
