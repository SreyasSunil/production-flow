import { api, requireApiPermission, type RouteContext } from "@/lib/api";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { deleteAvailability } from "@/server/services/employees";

export const DELETE = api(async (_req, ctx: RouteContext) => {
  const user = await requireApiPermission("availability.manage");
  const { id } = await ctx.params;
  const db = await getDb();
  const meta = await requestMeta();
  return deleteAvailability(db, user, id, meta);
});
