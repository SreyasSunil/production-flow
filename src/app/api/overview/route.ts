import { api, requireApiUser } from "@/lib/api";
import { getDb } from "@/server/db/client";
import { getOverview } from "@/server/services/analytics";

export const GET = api(async () => {
  const user = await requireApiUser();
  const db = await getDb();
  return getOverview(db, user);
});
