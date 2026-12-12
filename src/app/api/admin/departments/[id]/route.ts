import { api, parsePatch, requireApiPermission, type RouteContext } from "@/lib/api";
import { departmentSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { deleteDepartment, updateDepartment } from "@/server/services/admin";

export const PATCH = api(async (req, ctx: RouteContext) => {
  const actor = await requireApiPermission("admin.taxonomy");
  const { id } = await ctx.params;
  const patch = await parsePatch(req, departmentSchema.partial());
  const db = await getDb();
  const meta = await requestMeta();
  return updateDepartment(db, actor, id, patch, meta);
});

export const DELETE = api(async (_req, ctx: RouteContext) => {
  const actor = await requireApiPermission("admin.taxonomy");
  const { id } = await ctx.params;
  const db = await getDb();
  const meta = await requestMeta();
  return deleteDepartment(db, actor, id, meta);
});
