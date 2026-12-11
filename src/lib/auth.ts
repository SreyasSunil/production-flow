import { cache } from "react";
import { cookies, headers } from "next/headers";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, sql } from "drizzle-orm";
import { getDb } from "@/server/db/client";
import {
  designations,
  employees,
  permissions as permissionsTable,
  rolePermissions,
  roles,
  sessions,
  userBranches,
  userDepartments,
  users,
} from "@/server/db/schema";
import { UnauthorizedError, ForbiddenError } from "@/lib/errors";
import { ALL_PERMISSION_KEYS, isGlobalRole } from "@/lib/permissions";
import { authSecret } from "@/server/config";

export const SESSION_COOKIE = "pf_session";
const SESSION_TTL_DAYS = 30;

export { hashPassword, verifyPassword } from "@/lib/password";

/** Departments and branches a login may see and edit; null = all. See src/server/scope.ts. */
export type CrewScope = { departmentIds: string[] | null; branchIds: string[] | null };

export type AuthUser = {
  id: string;
  email: string;
  name: string;
  roleId: string;
  roleKey: string;
  roleName: string;
  permissions: string[];
  employeeId: string | null;
  employeeName: string | null;
  designationName: string | null;
  avatarColor: string;
  isGlobal: boolean;
  mustChangePassword: boolean;
  crewScope: CrewScope;
};

/* ------------------------------------------------------------------ */
/* Passwords                                                           */
/* ------------------------------------------------------------------ */

/* Passwords are hashed with scrypt in src/lib/password.ts (no Next runtime deps). */

/* ------------------------------------------------------------------ */
/* Sessions                                                            */
/* ------------------------------------------------------------------ */

function sessionDigest(token: string) {
  return createHash("sha256")
    .update(`${token}:${authSecret()}`)
    .digest("hex");
}

export async function issueSession(
  userId: string,
  meta: { ip?: string | null; userAgent?: string | null } = {},
) {
  const db = await getDb();
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);
  await db.insert(sessions).values({
    tokenHash: sessionDigest(token),
    userId,
    expiresAt,
    ipAddress: meta.ip?.slice(0, 60) ?? null,
    userAgent: meta.userAgent?.slice(0, 500) ?? null,
  });
  return { token, expiresAt };
}

export async function setSessionCookie(token: string, expiresAt: Date) {
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSessionCookie() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

/** Hash of the session token on this request, so callers can keep it while revoking the rest. */
export async function currentSessionHash(): Promise<string | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  return token ? sessionDigest(token) : null;
}

export async function revokeCurrentSession() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return;
  const db = await getDb();
  await db.delete(sessions).where(eq(sessions.tokenHash, sessionDigest(token)));
}

/* ------------------------------------------------------------------ */
/* Current user                                                        */
/* ------------------------------------------------------------------ */

export const getCurrentUser = cache(async (): Promise<AuthUser | null> => {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const db = await getDb();
  const rows = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      isActive: users.isActive,
      mustChangePassword: users.mustChangePassword,
      allDepartments: users.allDepartments,
      allBranches: users.allBranches,
      roleId: roles.id,
      roleKey: roles.key,
      roleName: roles.name,
      employeeId: users.employeeId,
      employeeFirst: employees.firstName,
      employeeLast: employees.lastName,
      employeeColor: employees.avatarColor,
      designationName: designations.name,
      expiresAt: sessions.expiresAt,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .innerJoin(roles, eq(roles.id, users.roleId))
    .leftJoin(employees, eq(employees.id, users.employeeId))
    .leftJoin(designations, eq(designations.id, employees.designationId))
    .where(and(eq(sessions.tokenHash, sessionDigest(token)), gt(sessions.expiresAt, new Date())))
    .limit(1);

  const row = rows[0];
  if (!row || !row.isActive) return null;

  let permissionKeys: string[] = ALL_PERMISSION_KEYS;
  if (row.roleKey !== "super_admin") {
    const granted = await db
      .select({ key: permissionsTable.key })
      .from(rolePermissions)
      .innerJoin(permissionsTable, eq(permissionsTable.id, rolePermissions.permissionId))
      .where(eq(rolePermissions.roleId, row.roleId));
    permissionKeys = granted.map((item) => item.key);
    // A role with an empty matrix should not lock out the workspace silently.
    if (permissionKeys.length === 0) permissionKeys = [];
  }

  const employeeName =
    row.employeeFirst && row.employeeLast ? `${row.employeeFirst} ${row.employeeLast}` : null;

  // Super Admin always sees all crew, whatever is stored for the account.
  const isSuperAdmin = row.roleKey === "super_admin";
  const [departmentRows, branchRows] = await Promise.all([
    isSuperAdmin || row.allDepartments
      ? null
      : db.select({ id: userDepartments.departmentId }).from(userDepartments).where(eq(userDepartments.userId, row.id)),
    isSuperAdmin || row.allBranches
      ? null
      : db.select({ id: userBranches.branchId }).from(userBranches).where(eq(userBranches.userId, row.id)),
  ]);

  return {
    id: row.id,
    email: row.email,
    name: row.name,
    roleId: row.roleId,
    roleKey: row.roleKey,
    roleName: row.roleName,
    permissions: permissionKeys,
    employeeId: row.employeeId,
    employeeName,
    designationName: row.designationName,
    avatarColor: row.employeeColor ?? "#4f46e5",
    isGlobal: isGlobalRole(row.roleKey),
    mustChangePassword: row.mustChangePassword,
    crewScope: {
      departmentIds: departmentRows ? departmentRows.map((item) => item.id) : null,
      branchIds: branchRows ? branchRows.map((item) => item.id) : null,
    },
  };
});

export async function requireUser(): Promise<AuthUser> {
  const user = await getCurrentUser();
  if (!user) throw new UnauthorizedError();
  return user;
}

export async function requirePageUser(): Promise<AuthUser> {
  const user = await getCurrentUser();
  if (!user) {
    const { redirect } = await import("next/navigation");
    redirect("/login");
    throw new UnauthorizedError();
  }
  return user;
}

export function requirePermission(user: AuthUser, key: string) {
  if (!user.permissions.includes(key)) {
    throw new ForbiddenError(`You need the “${key}” permission to perform this action.`);
  }
}

/* ------------------------------------------------------------------ */
/* Request metadata                                                    */
/* ------------------------------------------------------------------ */

export async function requestMeta() {
  const headerStore = await headers();
  const forwarded = headerStore.get("x-forwarded-for");
  return {
    ip: forwarded?.split(",")[0]?.trim() ?? headerStore.get("x-real-ip") ?? null,
    userAgent: headerStore.get("user-agent"),
  };
}

/* ------------------------------------------------------------------ */
/* Login throttling                                                    */
/* ------------------------------------------------------------------ */

type Attempt = { count: number; firstAt: number };
const attempts = new Map<string, Attempt>();
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 12;

export function assertLoginAllowed(key: string) {
  const entry = attempts.get(key);
  if (!entry) return;
  if (Date.now() - entry.firstAt > WINDOW_MS) {
    attempts.delete(key);
    return;
  }
  if (entry.count >= MAX_ATTEMPTS) {
    const minutes = Math.ceil((WINDOW_MS - (Date.now() - entry.firstAt)) / 60000);
    throw new Error(`Too many sign-in attempts. Try again in ${minutes} minutes.`);
  }
}

export function recordLoginFailure(key: string) {
  const entry = attempts.get(key);
  if (!entry || Date.now() - entry.firstAt > WINDOW_MS) {
    attempts.set(key, { count: 1, firstAt: Date.now() });
  } else {
    entry.count += 1;
  }
}

export function clearLoginFailures(key: string) {
  attempts.delete(key);
}

export async function touchUserLogin(userId: string) {
  const db = await getDb();
  await db.update(users).set({ lastLoginAt: sql`now()` }).where(eq(users.id, userId));
}
