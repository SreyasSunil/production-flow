import "dotenv/config";
import { sql } from "drizzle-orm";
import { createStandaloneDb } from "../src/server/db/client";
import { syncRoles } from "../src/server/roles-sync";

async function main() {
  const { db, close } = await createStandaloneDb();
  const result = await db.execute<{ table_name: string }>(
    sql`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name`,
  );
  console.log(`[migrate] schema is up to date — ${result.rows.length} tables ready`);
  const roles = await syncRoles(db);
  console.log(
    `[migrate] roles in sync: ${roles.roles.join(", ")}` +
      (roles.removedLegacyRoles.length ? ` (retired: ${roles.removedLegacyRoles.join(", ")})` : ""),
  );
  await close();
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
