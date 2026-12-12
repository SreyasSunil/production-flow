import { api, parsePatch, requireApiPermission, type RouteContext } from "@/lib/api";
import { levelSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { deleteLevel, updateLevel } from "@/server/services/crew-setup";

export const PATCH = api(async (req, ctx: RouteContext) => {
  const actor = await requireApiPermission("admin.taxonomy");
  const { id } = await ctx.params;
  const patch = await parsePatch(req, levelSchema.partial());
  const db = await getDb();
  return updateLevel(db, actor, id, patch, await requestMeta());
});

export const DELETE = api(async (_req, ctx: RouteContext) => {
  const actor = await requireApiPermission("admin.taxonomy");
  const { id } = await ctx.params;
  const db = await getDb();
  return deleteLevel(db, actor, id, await requestMeta());
});
