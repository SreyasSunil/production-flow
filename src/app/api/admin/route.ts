import { api, requireApiAnyPermission } from "@/lib/api";
import { getDb } from "@/server/db/client";
import { getAdminData, listPermissionCatalog } from "@/server/services/admin";

export const GET = api(async () => {
  await requireApiAnyPermission(["admin.users", "admin.roles", "admin.taxonomy", "admin.settings"]);
  const db = await getDb();
  const [data, catalog] = await Promise.all([getAdminData(db), listPermissionCatalog(db)]);
  return { ...data, permissionCatalog: catalog };
});
