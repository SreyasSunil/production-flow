import { api, parseBody, requireApiPermission, type RouteContext } from "@/lib/api";
import { assignmentReplaceSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { replaceAssignment } from "@/server/services/assignments";

export const POST = api(async (req, ctx: RouteContext) => {
  const user = await requireApiPermission("assignments.update");
  const { id } = await ctx.params;
  const input = await parseBody(req, assignmentReplaceSchema);
  const db = await getDb();
  const meta = await requestMeta();
  return replaceAssignment(db, user, id, input, meta);
});
