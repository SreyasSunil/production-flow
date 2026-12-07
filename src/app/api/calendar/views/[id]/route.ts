import { api, requireApiUser, type RouteContext } from "@/lib/api";
import { getDb } from "@/server/db/client";
import { deleteSavedView } from "@/server/services/saved-views";

export const DELETE = api(async (_req, ctx: RouteContext) => {
  const user = await requireApiUser();
  const { id } = await ctx.params;
  const db = await getDb();
  return deleteSavedView(db, user, id);
});
