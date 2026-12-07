import { api, parseBody, requireApiPermission, type RouteContext } from "@/lib/api";
import { projectUpdateSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { deleteProject, getProjectDetail, updateProject } from "@/server/services/projects";

export const GET = api(async (_req, ctx: RouteContext) => {
  const user = await requireApiPermission("projects.view");
  const { id } = await ctx.params;
  const db = await getDb();
  return getProjectDetail(db, user, id);
});

export const PATCH = api(async (req, ctx: RouteContext) => {
  const user = await requireApiPermission("projects.update");
  const { id } = await ctx.params;
  const patch = await parseBody(req, projectUpdateSchema);
  const db = await getDb();
  const meta = await requestMeta();
  return updateProject(db, user, id, patch, meta);
});

export const DELETE = api(async (_req, ctx: RouteContext) => {
  const user = await requireApiPermission("projects.delete");
  const { id } = await ctx.params;
  const db = await getDb();
  const meta = await requestMeta();
  return deleteProject(db, user, id, meta);
});
