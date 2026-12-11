import { api, parseBody, requireApiPermission } from "@/lib/api";
import { levelSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { createLevel } from "@/server/services/crew-setup";

export const POST = api(async (req) => {
  const actor = await requireApiPermission("admin.taxonomy");
  const input = await parseBody(req, levelSchema);
  const db = await getDb();
  return createLevel(db, actor, input, await requestMeta());
});
