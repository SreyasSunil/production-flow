import { api, parseBody, parseSearchParams, requireApiPermission } from "@/lib/api";
import { employeeCreateSchema, employeeFilterSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { createEmployee, listEmployees } from "@/server/services/employees";

export const GET = api(async (req) => {
  const user = await requireApiPermission("employees.view");
  const filters = parseSearchParams(req, employeeFilterSchema);
  const db = await getDb();
  return listEmployees(db, user, filters);
});

export const POST = api(async (req) => {
  const user = await requireApiPermission("employees.create");
  const input = await parseBody(req, employeeCreateSchema);
  const db = await getDb();
  const meta = await requestMeta();
  return createEmployee(db, user, input, meta);
});
