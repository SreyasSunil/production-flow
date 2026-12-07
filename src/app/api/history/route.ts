import { api, parseSearchParams, requireApiPermission } from "@/lib/api";
import { historyFilterSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { historyOptions, listHistory } from "@/server/services/history";

export const GET = api(async (req) => {
  const user = await requireApiPermission("history.view");
  const filters = parseSearchParams(req, historyFilterSchema);
  const db = await getDb();
  return listHistory(db, user, filters);
});
