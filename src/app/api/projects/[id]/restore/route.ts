import { api, requireApiPermission, type RouteContext } from "@/lib/api";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { restoreProject } from "@/server/services/projects";

export const POST = api(async (_req, ctx: RouteContext) => {
  const user = await requireApiPermission("projects.archive");
  const { id } = await ctx.params;
  const db = await getDb();
  const meta = await requestMeta();
  return restoreProject(db, user, id, meta);
});
