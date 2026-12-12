import { api, parsePatch, requireApiPermission, type RouteContext } from "@/lib/api";
import { documentUpdateSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { deleteDocument, updateDocument } from "@/server/services/employee-records";

export const PATCH = api(async (req, ctx: RouteContext) => {
  const user = await requireApiPermission("employees.update");
  const { id } = await ctx.params;
  const patch = await parsePatch(req, documentUpdateSchema);
  const db = await getDb();
  return updateDocument(db, user, id, patch, await requestMeta());
});

export const DELETE = api(async (_req, ctx: RouteContext) => {
  const user = await requireApiPermission("employees.update");
  const { id } = await ctx.params;
  const db = await getDb();
  return deleteDocument(db, user, id, await requestMeta());
});
