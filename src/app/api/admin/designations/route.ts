import { api, parseBody, requireApiPermission } from "@/lib/api";
import { designationSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { createDesignation } from "@/server/services/admin";

export const POST = api(async (req) => {
  const actor = await requireApiPermission("admin.taxonomy");
  const input = await parseBody(req, designationSchema);
  const db = await getDb();
  const meta = await requestMeta();
  return createDesignation(db, actor, input, meta);
});
