import { api, parseBody, requireApiPermission } from "@/lib/api";
import { boardSetSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { setBoardCells } from "@/server/services/board";

/** Types a code onto the board for a range of days, or clears it (legendId null). */
export const PUT = api(async (req) => {
  const user = await requireApiPermission("board.update");
  const input = await parseBody(req, boardSetSchema);
  const db = await getDb();
  return setBoardCells(db, user, input, await requestMeta());
});
