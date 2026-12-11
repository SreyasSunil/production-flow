import { api, parseBody, requireApiPermission } from "@/lib/api";
import { levelOrderSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { reorderLevels } from "@/server/services/crew-setup";

/** Saves the whole order at once (most senior first), so two quick moves can't interleave. */
export const PUT = api(async (req) => {
  const actor = await requireApiPermission("admin.taxonomy");
  const { orderedIds } = await parseBody(req, levelOrderSchema);
  const db = await getDb();
  return reorderLevels(db, actor, orderedIds, await requestMeta());
});
