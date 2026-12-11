import { api, parseBody, requireApiPermission, type RouteContext } from "@/lib/api";
import { adminResetPasswordSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { adminResetPassword } from "@/server/services/passwords";

export const POST = api(async (req, ctx: RouteContext) => {
  const actor = await requireApiPermission("admin.users");
  const { id } = await ctx.params;
  const input = await parseBody(req, adminResetPasswordSchema);
  const db = await getDb();
  const meta = await requestMeta();
  return adminResetPassword(db, actor, id, input, meta);
});
