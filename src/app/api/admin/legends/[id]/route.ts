import { api, parsePatch, requireApiPermission, type RouteContext } from "@/lib/api";
import { legendSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { deleteLegend, updateLegend } from "@/server/services/crew-setup";

export const PATCH = api(async (req, ctx: RouteContext) => {
  const actor = await requireApiPermission("admin.taxonomy");
  const { id } = await ctx.params;
  const patch = await parsePatch(req, legendSchema.partial());
  const db = await getDb();
  return updateLegend(db, actor, id, patch, await requestMeta());
});

export const DELETE = api(async (_req, ctx: RouteContext) => {
  const actor = await requireApiPermission("admin.taxonomy");
  const { id } = await ctx.params;
  const db = await getDb();
  return deleteLegend(db, actor, id, await requestMeta());
});
