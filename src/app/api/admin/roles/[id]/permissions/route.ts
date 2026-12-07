import { api, parseBody, requireApiPermission, type RouteContext } from "@/lib/api";
import { rolePermissionsSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { updateRolePermissions } from "@/server/services/admin";

export const PUT = api(async (req, ctx: RouteContext) => {
  const actor = await requireApiPermission("admin.roles");
  const { id } = await ctx.params;
  const { permissionKeys } = await parseBody(req, rolePermissionsSchema);
  const db = await getDb();
  const meta = await requestMeta();
  return updateRolePermissions(db, actor, id, permissionKeys, meta);
});
