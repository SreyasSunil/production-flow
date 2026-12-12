import { api, parseBody, requireApiPermission } from "@/lib/api";
import { levelOrderSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { reorderLegends } from "@/server/services/crew-setup";

/** Saves the whole order at once, like levels, so quick moves can't interleave. */
export const PUT = api(async (req) => {
  const actor = await requireApiPermission("admin.taxonomy");
  const { orderedIds } = await parseBody(req, levelOrderSchema);
  const db = await getDb();
  return reorderLegends(db, actor, orderedIds, await requestMeta());
});
