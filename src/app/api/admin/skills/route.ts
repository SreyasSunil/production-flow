import { api, parseBody, requireApiPermission } from "@/lib/api";
import { skillSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { createSkill } from "@/server/services/admin";

export const POST = api(async (req) => {
  const actor = await requireApiPermission("admin.taxonomy");
  const input = await parseBody(req, skillSchema);
  const db = await getDb();
  const meta = await requestMeta();
  return createSkill(db, actor, input, meta);
});
