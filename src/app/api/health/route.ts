import { api } from "@/lib/api";
import { getDb } from "@/server/db/client";
import { sql } from "drizzle-orm";

export const GET = api(async () => {
  const db = await getDb();
  const result = await db.execute<{ ok: number }>(sql`select 1 as ok`);
  return {
    status: "ok",
    database: "up",
    checked: result.rows.length > 0,
    timestamp: new Date().toISOString(),
  };
});
