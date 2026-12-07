import { api, parseBody, requireApiPermission, type RouteContext } from "@/lib/api";
import { milestoneCreateSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { createMilestone, listMilestones } from "@/server/services/milestones";

export const GET = api(async (_req, ctx: RouteContext) => {
  await requireApiPermission("projects.view");
  const { id } = await ctx.params;
  const db = await getDb();
  return { items: await listMilestones(db, id) };
});

export const POST = api(async (req, ctx: RouteContext) => {
  const user = await requireApiPermission("projects.update");
  const { id } = await ctx.params;
  const input = await parseBody(req, milestoneCreateSchema);
  const db = await getDb();
  const meta = await requestMeta();
  return createMilestone(db, user, id, input, meta);
});
