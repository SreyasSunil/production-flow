import { api, parseBody, parseSearchParams, requireApiPermission } from "@/lib/api";
import { assignmentCreateSchema, assignmentFilterSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { createAssignment, listAssignments } from "@/server/services/assignments";

export const GET = api(async (req) => {
  const user = await requireApiPermission("assignments.view");
  const filters = parseSearchParams(req, assignmentFilterSchema);
  const db = await getDb();
  return listAssignments(db, user, filters);
});

export const POST = api(async (req) => {
  const user = await requireApiPermission("assignments.create");
  const input = await parseBody(req, assignmentCreateSchema);
  const db = await getDb();
  const meta = await requestMeta();
  return createAssignment(db, user, input, meta);
});
