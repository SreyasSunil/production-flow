import { and, count, desc, eq, gte, ilike, lte, or, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import { assignmentChangeEvents, employees, projects, users } from "@/server/db/schema";
import type { AuthUser } from "@/lib/auth";
import { visibleProjectCondition } from "@/server/authz";
import { historyColumns, historyJoins, mapHistory } from "@/server/repository";
import type { HistoryEvent, Paginated } from "@/lib/types";

export type HistoryFilters = {
  employeeId?: string;
  projectId?: string;
  roleId?: string;
  userId?: string;
  changeType?: string;
  from?: string;
  to?: string;
  q?: string;
  page: number;
  pageSize: number;
};

function buildWhere(db: AppDatabase, user: AuthUser, filters: HistoryFilters) {
  const { prevEmployee, newEmployee, prevRole, newRole } = historyJoins();
  const conditions: SQL[] = [];
  const scope = visibleProjectCondition(db, user);
  if (scope) conditions.push(scope);
  if (filters.employeeId) conditions.push(eq(assignmentChangeEvents.employeeId, filters.employeeId));
  if (filters.projectId) conditions.push(eq(assignmentChangeEvents.projectId, filters.projectId));
  if (filters.roleId) {
    conditions.push(
      or(
        eq(assignmentChangeEvents.newRoleId, filters.roleId),
        eq(assignmentChangeEvents.previousRoleId, filters.roleId),
      )!,
    );
  }
  if (filters.userId) conditions.push(eq(assignmentChangeEvents.changedById, filters.userId));
  if (filters.changeType) {
    conditions.push(eq(assignmentChangeEvents.changeType, filters.changeType as "created"));
  }
  if (filters.from) conditions.push(gte(assignmentChangeEvents.changedAt, new Date(`${filters.from}T00:00:00`)));
  if (filters.to) conditions.push(lte(assignmentChangeEvents.changedAt, new Date(`${filters.to}T23:59:59`)));
  if (filters.q) {
    const term = `%${filters.q}%`;
    conditions.push(
      or(
        ilike(employees.firstName, term),
        ilike(employees.lastName, term),
        ilike(projects.name, term),
        ilike(projects.projectCode, term),
        ilike(assignmentChangeEvents.reason, term),
      )!,
    );
  }
  // silence unused destructuring while keeping join aliases in scope for future filters
  void prevEmployee;
  void newEmployee;
  void prevRole;
  void newRole;
  return conditions.length ? and(...conditions) : undefined;
}

export async function listHistory(
  db: AppDatabase,
  user: AuthUser,
  filters: HistoryFilters,
): Promise<Paginated<HistoryEvent>> {
  const where = buildWhere(db, user, filters);
  const { prevEmployee, newEmployee, prevRole, newRole } = historyJoins();

  const countRows = await db
    .select({ total: count() })
    .from(assignmentChangeEvents)
    .innerJoin(employees, eq(employees.id, assignmentChangeEvents.employeeId))
    .innerJoin(projects, eq(projects.id, assignmentChangeEvents.projectId))
    .where(where);
  const total = Number(countRows[0]?.total ?? 0);

  const rows = await db
    .select(historyColumns())
    .from(assignmentChangeEvents)
    .innerJoin(employees, eq(employees.id, assignmentChangeEvents.employeeId))
    .innerJoin(projects, eq(projects.id, assignmentChangeEvents.projectId))
    .leftJoin(users, eq(users.id, assignmentChangeEvents.changedById))
    .leftJoin(prevEmployee, eq(prevEmployee.id, assignmentChangeEvents.previousEmployeeId))
    .leftJoin(newEmployee, eq(newEmployee.id, assignmentChangeEvents.newEmployeeId))
    .leftJoin(prevRole, eq(prevRole.id, assignmentChangeEvents.previousRoleId))
    .leftJoin(newRole, eq(newRole.id, assignmentChangeEvents.newRoleId))
    .where(where)
    .orderBy(desc(assignmentChangeEvents.changedAt))
    .limit(filters.pageSize)
    .offset((filters.page - 1) * filters.pageSize);

  return {
    items: rows.map((row) => mapHistory(row as unknown as Record<string, unknown>)),
    page: filters.page,
    pageSize: filters.pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / filters.pageSize)),
  };
}

export async function assignmentHistory(db: AppDatabase, assignmentId: string): Promise<HistoryEvent[]> {
  const { prevEmployee, newEmployee, prevRole, newRole } = historyJoins();
  const rows = await db
    .select(historyColumns())
    .from(assignmentChangeEvents)
    .innerJoin(employees, eq(employees.id, assignmentChangeEvents.employeeId))
    .innerJoin(projects, eq(projects.id, assignmentChangeEvents.projectId))
    .leftJoin(users, eq(users.id, assignmentChangeEvents.changedById))
    .leftJoin(prevEmployee, eq(prevEmployee.id, assignmentChangeEvents.previousEmployeeId))
    .leftJoin(newEmployee, eq(newEmployee.id, assignmentChangeEvents.newEmployeeId))
    .leftJoin(prevRole, eq(prevRole.id, assignmentChangeEvents.previousRoleId))
    .leftJoin(newRole, eq(newRole.id, assignmentChangeEvents.newRoleId))
    .where(eq(assignmentChangeEvents.assignmentId, assignmentId))
    .orderBy(desc(assignmentChangeEvents.changedAt));
  return rows.map((row) => mapHistory(row as unknown as Record<string, unknown>));
}

export async function historyOptions(db: AppDatabase) {
  const [userRows, changeTypeRows] = await Promise.all([
    db.select({ id: users.id, name: users.name }).from(users).orderBy(users.name),
    db
      .select({ changeType: assignmentChangeEvents.changeType, total: count() })
      .from(assignmentChangeEvents)
      .groupBy(assignmentChangeEvents.changeType),
  ]);
  return {
    users: userRows,
    changeTypes: changeTypeRows.map((row) => ({ type: row.changeType, count: Number(row.total) })),
  };
}
