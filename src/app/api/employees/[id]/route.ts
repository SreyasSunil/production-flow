import { api, parsePatch, requireApiPermission, type RouteContext } from "@/lib/api";
import { employeeUpdateSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { deactivateEmployee, getEmployeeDetail, updateEmployee } from "@/server/services/employees";

export const GET = api(async (_req, ctx: RouteContext) => {
  const user = await requireApiPermission("employees.view");
  const { id } = await ctx.params;
  const db = await getDb();
  return getEmployeeDetail(db, user, id);
});

export const PATCH = api(async (req, ctx: RouteContext) => {
  const user = await requireApiPermission("employees.update");
  const { id } = await ctx.params;
  const patch = await parsePatch(req, employeeUpdateSchema);
  const db = await getDb();
  const meta = await requestMeta();
  return updateEmployee(db, user, id, patch, meta);
});

export const DELETE = api(async (_req, ctx: RouteContext) => {
  const user = await requireApiPermission("employees.delete");
  const { id } = await ctx.params;
  const db = await getDb();
  const meta = await requestMeta();
  return deactivateEmployee(db, user, id, meta);
});
