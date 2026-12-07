import { api, parseSearchParams, requireApiPermission } from "@/lib/api";
import { conflictCheckSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { previewConflicts } from "@/server/services/assignments";

export const GET = api(async (req) => {
  const user = await requireApiPermission("assignments.view");
  const input = parseSearchParams(req, conflictCheckSchema);
  const db = await getDb();
  return previewConflicts(db, user, input);
});
