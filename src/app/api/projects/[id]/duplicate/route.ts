import { api, parseBody, requireApiPermission, type RouteContext } from "@/lib/api";
import { duplicateProjectSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { duplicateProject } from "@/server/services/projects";

export const POST = api(async (req, ctx: RouteContext) => {
  const user = await requireApiPermission("projects.create");
  const { id } = await ctx.params;
  const input = await parseBody(req, duplicateProjectSchema);
  const db = await getDb();
  const meta = await requestMeta();
  return duplicateProject(db, user, id, input, meta);
});
