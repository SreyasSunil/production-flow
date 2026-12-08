import { api, parseBody, requireApiPermission, type RouteContext } from "@/lib/api";
import { documentCreateSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { createDocument, listDocuments } from "@/server/services/employee-records";

export const GET = api(async (_req, ctx: RouteContext) => {
  const user = await requireApiPermission("employees.view");
  const { id } = await ctx.params;
  const db = await getDb();
  return { items: await listDocuments(db, user, id) };
});

export const POST = api(async (req, ctx: RouteContext) => {
  const user = await requireApiPermission("employees.update");
  const { id } = await ctx.params;
  const input = await parseBody(req, documentCreateSchema);
  const db = await getDb();
  return createDocument(db, user, id, input, await requestMeta());
});
