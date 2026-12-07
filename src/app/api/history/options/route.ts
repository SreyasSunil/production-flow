import { api, requireApiPermission } from "@/lib/api";
import { getDb } from "@/server/db/client";
import { historyOptions } from "@/server/services/history";

export const GET = api(async () => {
  await requireApiPermission("history.view");
  const db = await getDb();
  return historyOptions(db);
});
