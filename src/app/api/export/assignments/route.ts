import { api, csvResponse, requireApiPermission } from "@/lib/api";
import { getDb } from "@/server/db/client";
import { assignmentsExport } from "@/server/services/exports";

export const GET = api(async () => {
  const user = await requireApiPermission("exports.run");
  const db = await getDb();
  const { filename, rows } = await assignmentsExport(db, user);
  return csvResponse(filename, rows);
});
