import { api, requireApiUser } from "@/lib/api";
import { getDb } from "@/server/db/client";
import { globalSearch } from "@/server/services/search";

export const GET = api(async (req) => {
  await requireApiUser();
  const term = req.nextUrl.searchParams.get("q") ?? "";
  const db = await getDb();
  return globalSearch(db, await requireApiUser(), term);
});
