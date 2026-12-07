import { api, parseBody, requireApiPermission, type RouteContext } from "@/lib/api";
import { userUpdateSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { updateUser } from "@/server/services/admin";

export const PATCH = api(async (req, ctx: RouteContext) => {
  const actor = await requireApiPermission("admin.users");
  const { id } = await ctx.params;
  const patch = await parseBody(req, userUpdateSchema);
  const db = await getDb();
  const meta = await requestMeta();
  return updateUser(db, actor, id, patch, meta);
});
