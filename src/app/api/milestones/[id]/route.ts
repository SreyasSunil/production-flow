import { api, parsePatch, requireApiPermission, type RouteContext } from "@/lib/api";
import { milestoneUpdateSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { deleteMilestone, updateMilestone } from "@/server/services/milestones";

export const PATCH = api(async (req, ctx: RouteContext) => {
  const user = await requireApiPermission("projects.update");
  const { id } = await ctx.params;
  const patch = await parsePatch(req, milestoneUpdateSchema);
  const db = await getDb();
  const meta = await requestMeta();
  return updateMilestone(db, user, id, patch, meta);
});

export const DELETE = api(async (_req, ctx: RouteContext) => {
  const user = await requireApiPermission("projects.update");
  const { id } = await ctx.params;
  const db = await getDb();
  const meta = await requestMeta();
  return deleteMilestone(db, user, id, meta);
});
