import { api, parseBody, requireApiPermission, type RouteContext } from "@/lib/api";
import { visaCreateSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { createVisa, listVisas } from "@/server/services/visas";

export const GET = api(async (_req, ctx: RouteContext) => {
  const user = await requireApiPermission("employees.view");
  const { id } = await ctx.params;
  const db = await getDb();
  return { items: await listVisas(db, user, id) };
});

export const POST = api(async (req, ctx: RouteContext) => {
  const user = await requireApiPermission("employees.update");
  const { id } = await ctx.params;
  const input = await parseBody(req, visaCreateSchema);
  const db = await getDb();
  return createVisa(db, user, id, input, await requestMeta());
});
