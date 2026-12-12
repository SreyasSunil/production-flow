import { api, parseBody, requireApiPermission } from "@/lib/api";
import { legendSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { createLegend } from "@/server/services/crew-setup";

export const POST = api(async (req) => {
  const actor = await requireApiPermission("admin.taxonomy");
  const input = await parseBody(req, legendSchema);
  const db = await getDb();
  return createLegend(db, actor, input, await requestMeta());
});
