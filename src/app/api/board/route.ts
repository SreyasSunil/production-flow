import { api, parseSearchParams, requireApiPermission } from "@/lib/api";
import { boardQuerySchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { getBoard } from "@/server/services/board";

/** The crew status board for a date range, limited to the crew this login looks after. */
export const GET = api(async (req) => {
  const user = await requireApiPermission("employees.view");
  const filters = parseSearchParams(req, boardQuerySchema);
  const db = await getDb();
  return getBoard(db, user, filters);
});
