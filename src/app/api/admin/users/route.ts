import { api, parseBody, requireApiPermission } from "@/lib/api";
import { userCreateSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { createUser } from "@/server/services/admin";

export const POST = api(async (req) => {
  const actor = await requireApiPermission("admin.users");
  const input = await parseBody(req, userCreateSchema);
  const db = await getDb();
  const meta = await requestMeta();
  return createUser(db, actor, input, meta);
});
