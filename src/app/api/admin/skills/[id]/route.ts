import { api, requireApiPermission, type RouteContext } from "@/lib/api";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { deleteSkill } from "@/server/services/admin";

export const DELETE = api(async (_req, ctx: RouteContext) => {
  const actor = await requireApiPermission("admin.taxonomy");
  const { id } = await ctx.params;
  const db = await getDb();
  const meta = await requestMeta();
  return deleteSkill(db, actor, id, meta);
});
