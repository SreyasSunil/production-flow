import { and, eq, inArray, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import { employees } from "@/server/db/schema";
import type { AuthUser, CrewScope } from "@/lib/auth";
import { ForbiddenError, NotFoundError } from "@/lib/errors";

/**
 * Crew scope: which departments and branches a login may see and edit, set per user by the admin.
 * `null` means "all". Enforced here on the server; the UI only mirrors it.
 */
export const UNRESTRICTED_SCOPE: CrewScope = { departmentIds: null, branchIds: null };

export function isUnrestricted(scope: CrewScope) {
  return scope.departmentIds === null && scope.branchIds === null;
}

/** SQL predicate on the employees table, or undefined when the login sees everyone. */
export function crewScopeCondition(user: Pick<AuthUser, "crewScope">): SQL | undefined {
  const { departmentIds, branchIds } = user.crewScope;
  const clauses: SQL[] = [];
  // An empty list means "none": the admin restricted the login but picked nothing yet.
  if (departmentIds !== null) {
    clauses.push(departmentIds.length ? inArray(employees.departmentId, departmentIds) : sql`false`);
  }
  if (branchIds !== null) {
    clauses.push(branchIds.length ? inArray(employees.branchId, branchIds) : sql`false`);
  }
  if (!clauses.length) return undefined;
  return clauses.length === 1 ? clauses[0] : and(...clauses);
}

export function scopeAllows(
  user: Pick<AuthUser, "crewScope">,
  target: { departmentId: string; branchId: string | null },
) {
  const { departmentIds, branchIds } = user.crewScope;
  if (departmentIds !== null && !departmentIds.includes(target.departmentId)) return false;
  if (branchIds !== null && (!target.branchId || !branchIds.includes(target.branchId))) return false;
  return true;
}

/** For creating crew or moving them: the destination must be inside the login's scope too. */
export function assertScopeAllows(
  user: Pick<AuthUser, "crewScope">,
  target: { departmentId: string; branchId: string | null },
) {
  if (!scopeAllows(user, target)) {
    throw new ForbiddenError("You can only add or move crew within the departments and branches you look after.");
  }
}

/**
 * Loads a crew member's department and branch, refusing anyone outside the login's scope.
 * Out-of-scope crew get "not found" rather than "forbidden", so their existence isn't revealed.
 */
export async function assertCrewAccess(db: AppDatabase, user: Pick<AuthUser, "crewScope">, employeeId: string) {
  const [row] = await db
    .select({ id: employees.id, departmentId: employees.departmentId, branchId: employees.branchId })
    .from(employees)
    .where(eq(employees.id, employeeId))
    .limit(1);
  if (!row || !scopeAllows(user, row)) throw new NotFoundError("Crew member not found.");
  return row;
}

/** IDs of crew the login may see, or null for everyone. Used where a join is awkward (calendar, exports). */
export async function visibleCrewIds(db: AppDatabase, user: Pick<AuthUser, "crewScope">): Promise<Set<string> | null> {
  const condition = crewScopeCondition(user);
  if (!condition) return null;
  const rows = await db.select({ id: employees.id }).from(employees).where(condition);
  return new Set(rows.map((row) => row.id));
}
