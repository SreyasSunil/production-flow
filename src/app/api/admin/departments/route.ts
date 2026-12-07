import { api, parseBody, requireApiPermission } from "@/lib/api";
import { departmentSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { createDepartment } from "@/server/services/admin";

export const POST = api(async (req) => {
  const actor = await requireApiPermission("admin.taxonomy");
  const input = await parseBody(req, departmentSchema);
  const db = await getDb();
  const meta = await requestMeta();
  return createDepartment(db, actor, input, meta);
});
