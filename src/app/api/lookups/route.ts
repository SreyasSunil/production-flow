import { api, requireApiUser } from "@/lib/api";
import { getDb } from "@/server/db/client";
import { getLookups } from "@/server/services/lookups";

export const GET = api(async () => {
  const user = await requireApiUser();
  const db = await getDb();
  return getLookups(db, user);
});
