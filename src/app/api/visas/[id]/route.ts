import { api, parsePatch, requireApiPermission, type RouteContext } from "@/lib/api";
import { visaUpdateSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { deleteVisa, updateVisa } from "@/server/services/visas";

export const PATCH = api(async (req, ctx: RouteContext) => {
  const user = await requireApiPermission("employees.update");
  const { id } = await ctx.params;
  const patch = await parsePatch(req, visaUpdateSchema);
  const db = await getDb();
  return updateVisa(db, user, id, patch, await requestMeta());
});

export const DELETE = api(async (_req, ctx: RouteContext) => {
  const user = await requireApiPermission("employees.update");
  const { id } = await ctx.params;
  const db = await getDb();
  return deleteVisa(db, user, id, await requestMeta());
});
