import { api, parseBody, requireApiPermission, type RouteContext } from "@/lib/api";
import { assetCreateSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { createAsset, listAssets } from "@/server/services/employee-records";

export const GET = api(async (_req, ctx: RouteContext) => {
  const user = await requireApiPermission("employees.view");
  const { id } = await ctx.params;
  const db = await getDb();
  return { items: await listAssets(db, id, user) };
});

export const POST = api(async (req, ctx: RouteContext) => {
  const user = await requireApiPermission("employees.update");
  const { id } = await ctx.params;
  const input = await parseBody(req, assetCreateSchema);
  const db = await getDb();
  return createAsset(db, user, id, input, await requestMeta());
});
