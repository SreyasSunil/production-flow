import { api, parsePatch, requireApiPermission, type RouteContext } from "@/lib/api";
import { branchSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { deleteBranch, updateBranch } from "@/server/services/crew-setup";

export const PATCH = api(async (req, ctx: RouteContext) => {
  const actor = await requireApiPermission("admin.taxonomy");
  const { id } = await ctx.params;
  const patch = await parsePatch(req, branchSchema.partial());
  const db = await getDb();
  return updateBranch(db, actor, id, patch, await requestMeta());
});

export const DELETE = api(async (_req, ctx: RouteContext) => {
  const actor = await requireApiPermission("admin.taxonomy");
  const { id } = await ctx.params;
  const db = await getDb();
  return deleteBranch(db, actor, id, await requestMeta());
});
