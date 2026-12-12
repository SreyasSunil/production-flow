import { api, parsePatch, requireApiPermission, type RouteContext } from "@/lib/api";
import { designationSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { deleteDesignation, updateDesignation } from "@/server/services/admin";

export const PATCH = api(async (req, ctx: RouteContext) => {
  const actor = await requireApiPermission("admin.taxonomy");
  const { id } = await ctx.params;
  const patch = await parsePatch(req, designationSchema.partial());
  const db = await getDb();
  const meta = await requestMeta();
  return updateDesignation(db, actor, id, patch, meta);
});

export const DELETE = api(async (_req, ctx: RouteContext) => {
  const actor = await requireApiPermission("admin.taxonomy");
  const { id } = await ctx.params;
  const db = await getDb();
  const meta = await requestMeta();
  return deleteDesignation(db, actor, id, meta);
});
