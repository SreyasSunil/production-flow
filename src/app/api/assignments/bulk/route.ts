import { api, parseBody, requireApiPermission } from "@/lib/api";
import { assignmentBulkSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { bulkAssign } from "@/server/services/assignments";

export const POST = api(async (req) => {
  const user = await requireApiPermission("assignments.create");
  const input = await parseBody(req, assignmentBulkSchema);
  const db = await getDb();
  const meta = await requestMeta();
  return bulkAssign(db, user, input, meta);
});
