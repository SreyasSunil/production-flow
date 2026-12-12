import { api, parsePatch, requireApiPermission, type RouteContext } from "@/lib/api";
import { tripUpdateSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { deleteTrip, updateTrip } from "@/server/services/travel";

export const PATCH = api(async (req, ctx: RouteContext) => {
  const user = await requireApiPermission("travel.manage");
  const { id } = await ctx.params;
  const patch = await parsePatch(req, tripUpdateSchema);
  const db = await getDb();
  return updateTrip(db, user, id, patch, await requestMeta());
});

export const DELETE = api(async (_req, ctx: RouteContext) => {
  const user = await requireApiPermission("travel.manage");
  const { id } = await ctx.params;
  const db = await getDb();
  return deleteTrip(db, user, id, await requestMeta());
});
