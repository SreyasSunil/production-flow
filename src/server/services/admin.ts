import { and, asc, count, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import type { AuthUser } from "@/lib/auth";
import {
  auditLogs,
  crewLevels,
  departments,
  designations,
  employeeSkills,
  employees,
  permissions as permissionsTable,
  rolePermissions,
  roles,
  settings,
  skills,
  userBranches,
  userDepartments,
  users,
} from "@/server/db/schema";
import { assertBranchesExist, listBranches, listLegends, listLevels, listVisaTypes } from "@/server/services/crew-setup";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { hashPassword } from "@/lib/password";
import { writeAudit } from "@/server/events";
import type { AdminData } from "@/lib/types";

type RequestMeta = { ip?: string | null; userAgent?: string | null };

type ScopeInput = { departmentIds?: string[] | null; branchIds?: string[] | null };

/**
 * Stores which crew a login covers. null = all; a list = only those. Lists are replaced, not merged,
 * so the admin's latest choice is exactly what applies.
 */
async function saveUserScope(db: AppDatabase, userId: string, scope: ScopeInput) {
  if (scope.departmentIds !== undefined) {
    await db.delete(userDepartments).where(eq(userDepartments.userId, userId));
    if (scope.departmentIds?.length) {
      await db.insert(userDepartments).values([...new Set(scope.departmentIds)].map((departmentId) => ({ userId, departmentId })));
    }
  }
  if (scope.branchIds !== undefined) {
    await db.delete(userBranches).where(eq(userBranches.userId, userId));
    if (scope.branchIds?.length) {
      await db.insert(userBranches).values([...new Set(scope.branchIds)].map((branchId) => ({ userId, branchId })));
    }
  }
  const set: { allDepartments?: boolean; allBranches?: boolean } = {};
  if (scope.departmentIds !== undefined) set.allDepartments = scope.departmentIds === null;
  if (scope.branchIds !== undefined) set.allBranches = scope.branchIds === null;
  if (Object.keys(set).length) await db.update(users).set(set).where(eq(users.id, userId));
}

async function assertScopeTargetsExist(db: AppDatabase, scope: ScopeInput) {
  if (scope.departmentIds?.length) {
    const rows = await db.select({ id: departments.id }).from(departments).where(inArray(departments.id, scope.departmentIds));
    if (rows.length !== new Set(scope.departmentIds).size) throw new ValidationError("One of the chosen departments no longer exists.");
  }
  if (scope.branchIds?.length) await assertBranchesExist(db, scope.branchIds);
}

/** Titles are unique per department, and shared titles (no department) are unique among themselves. */
async function assertDesignationNameFree(db: AppDatabase, name: string, departmentId: string | null, exceptId?: string) {
  const rows = await db
    .select({ id: designations.id })
    .from(designations)
    .where(
      and(
        sql`lower(${designations.name}) = lower(${name})`,
        departmentId ? eq(designations.departmentId, departmentId) : isNull(designations.departmentId),
        exceptId ? sql`${designations.id} <> ${exceptId}` : undefined,
      ),
    )
    .limit(1);
  if (rows.length) {
    throw new ConflictError(
      departmentId ? `This department already has a title called "${name}".` : `There is already a shared title called "${name}".`,
    );
  }
}

export async function getAdminData(db: AppDatabase): Promise<AdminData> {
  const [
    userRows,
    roleRows,
    permissionRows,
    assignmentRows,
    departmentRows,
    designationRows,
    skillRows,
    skillCountRows,
    settingRows,
    userDepartmentRows,
    userBranchRows,
    branchRows,
    levelRows,
    visaTypeRows,
    legendRows,
  ] = await Promise.all([
    db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        roleId: roles.id,
        roleName: roles.name,
        roleKey: roles.key,
        employeeId: users.employeeId,
        employeeFirst: employees.firstName,
        employeeLast: employees.lastName,
        isActive: users.isActive,
        mustChangePassword: users.mustChangePassword,
        allDepartments: users.allDepartments,
        allBranches: users.allBranches,
        lastLoginAt: users.lastLoginAt,
        createdAt: users.createdAt,
      })
      .from(users)
      .innerJoin(roles, eq(roles.id, users.roleId))
      .leftJoin(employees, eq(employees.id, users.employeeId))
      .orderBy(asc(roles.rank), asc(users.name)),
    db.select().from(roles).orderBy(asc(roles.rank)),
    db
      .select({
        roleId: rolePermissions.roleId,
        key: permissionsTable.key,
        name: permissionsTable.name,
        group: permissionsTable.group,
        description: permissionsTable.description,
      })
      .from(rolePermissions)
      .innerJoin(permissionsTable, eq(permissionsTable.id, rolePermissions.permissionId)),
    db
      .select({ roleId: users.roleId, total: count() })
      .from(users)
      .groupBy(users.roleId),
    db
      .select({
        id: departments.id,
        name: departments.name,
        code: departments.code,
        color: departments.color,
        description: departments.description,
        employeeCount: count(employees.id),
      })
      .from(departments)
      .leftJoin(employees, eq(employees.departmentId, departments.id))
      .groupBy(departments.id)
      .orderBy(asc(departments.name)),
    db
      .select({
        id: designations.id,
        name: designations.name,
        category: designations.category,
        color: designations.color,
        isManagerial: designations.isManagerial,
        description: designations.description,
        employeeCount: count(employees.id),
        departmentId: designations.departmentId,
        departmentName: departments.name,
        levelId: designations.levelId,
        levelName: crewLevels.name,
        levelRank: crewLevels.rank,
      })
      .from(designations)
      .leftJoin(employees, eq(employees.designationId, designations.id))
      .leftJoin(departments, eq(departments.id, designations.departmentId))
      .leftJoin(crewLevels, eq(crewLevels.id, designations.levelId))
      .groupBy(designations.id, departments.name, crewLevels.name, crewLevels.rank)
      .orderBy(sql`${crewLevels.rank} asc nulls last`, asc(designations.name)),
    db
      .select({
        id: skills.id,
        name: skills.name,
        category: skills.category,
      })
      .from(skills)
      .orderBy(asc(skills.name)),
    db
      .select({ skillId: employeeSkills.skillId, total: count() })
      .from(employeeSkills)
      .groupBy(employeeSkills.skillId),
    db.select().from(settings).orderBy(asc(settings.key)),
    db.select().from(userDepartments),
    db.select().from(userBranches),
    listBranches(db),
    listLevels(db),
    listVisaTypes(db),
    listLegends(db),
  ]);

  const scopeLists = (rows: Array<{ userId: string; id: string }>) => {
    const map = new Map<string, string[]>();
    for (const row of rows) map.set(row.userId, [...(map.get(row.userId) ?? []), row.id]);
    return map;
  };
  const departmentsByUser = scopeLists(userDepartmentRows.map((row) => ({ userId: row.userId, id: row.departmentId })));
  const branchesByUser = scopeLists(userBranchRows.map((row) => ({ userId: row.userId, id: row.branchId })));

  const permissionsByRole = new Map<string, string[]>();
  for (const row of permissionRows) {
    const list = permissionsByRole.get(row.roleId) ?? [];
    list.push(row.key);
    permissionsByRole.set(row.roleId, list);
  }
  const userCountByRole = new Map(assignmentRows.map((row) => [row.roleId, Number(row.total)]));
  const skillCountById = new Map(skillCountRows.map((row) => [row.skillId, Number(row.total)]));

  return {
    users: userRows.map((row) => ({
      id: row.id,
      name: row.name,
      email: row.email,
      roleId: row.roleId,
      roleName: row.roleName,
      roleKey: row.roleKey,
      employeeId: row.employeeId,
      employeeName:
        row.employeeFirst && row.employeeLast ? `${row.employeeFirst} ${row.employeeLast}` : null,
      isActive: row.isActive,
      mustChangePassword: row.mustChangePassword,
      lastLoginAt: row.lastLoginAt ? new Date(row.lastLoginAt).toISOString() : null,
      createdAt: new Date(row.createdAt).toISOString(),
      // Super Admin always covers everyone, whatever is stored.
      departmentIds: row.roleKey === "super_admin" || row.allDepartments ? null : (departmentsByUser.get(row.id) ?? []),
      branchIds: row.roleKey === "super_admin" || row.allBranches ? null : (branchesByUser.get(row.id) ?? []),
    })),
    roles: roleRows.map((row) => ({
      id: row.id,
      key: row.key,
      name: row.name,
      description: row.description,
      isSystem: row.isSystem,
      permissionKeys: permissionsByRole.get(row.id) ?? [],
      userCount: userCountByRole.get(row.id) ?? 0,
    })),
    departments: departmentRows.map((row) => ({
      id: row.id,
      name: row.name,
      code: row.code,
      color: row.color,
      description: row.description,
      employeeCount: Number(row.employeeCount),
    })),
    designations: designationRows.map((row) => ({
      id: row.id,
      name: row.name,
      category: row.category,
      color: row.color,
      isManagerial: row.isManagerial,
      description: row.description,
      employeeCount: Number(row.employeeCount),
      departmentId: row.departmentId,
      departmentName: row.departmentName,
      levelId: row.levelId,
      levelName: row.levelName,
    })),
    branches: branchRows,
    levels: levelRows,
    visaTypes: visaTypeRows,
    legends: legendRows,
    skills: skillRows.map((row) => ({
      id: row.id,
      name: row.name,
      category: row.category,
      employeeCount: skillCountById.get(row.id) ?? 0,
    })),
    settings: Object.fromEntries(settingRows.map((row) => [row.key, row.value])),
  };
}

export async function listPermissionCatalog(db: AppDatabase) {
  const rows = await db.select().from(permissionsTable).orderBy(asc(permissionsTable.group), asc(permissionsTable.name));
  return rows;
}

export async function createUser(
  db: AppDatabase,
  actor: AuthUser,
  input: {
    name: string;
    email: string;
    password: string;
    roleId: string;
    employeeId?: string | null;
    isActive?: boolean;
    requireChange?: boolean;
  } & ScopeInput,
  meta: RequestMeta = {},
) {
  await assertScopeTargetsExist(db, input);
  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, input.email.toLowerCase()))
    .limit(1);
  if (existing.length) throw new ConflictError("A user with this email already exists.");

  if (input.employeeId) {
    const linked = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.employeeId, input.employeeId))
      .limit(1);
    if (linked.length) throw new ConflictError("This crew member is already linked to a user account.");
  }

  const [row] = await db
    .insert(users)
    .values({
      name: input.name,
      email: input.email.toLowerCase(),
      passwordHash: hashPassword(input.password),
      roleId: input.roleId,
      employeeId: input.employeeId ?? null,
      isActive: input.isActive ?? true,
      // The admin typed this password, so by default the person replaces it on first sign-in.
      mustChangePassword: input.requireChange ?? true,
    })
    .returning({ id: users.id });
  await saveUserScope(db, row.id, {
    departmentIds: input.departmentIds ?? null,
    branchIds: input.branchIds ?? null,
  });

  await writeAudit(db, {
    actorId: actor.id,
    action: "user.created",
    entityType: "user",
    entityId: row.id,
    summary: `Created user ${input.email}.`,
    after: { ...input, password: "***" },
    ...meta,
  });
  return { id: row.id };
}

export async function updateUser(
  db: AppDatabase,
  actor: AuthUser,
  id: string,
  patch: {
    name?: string;
    roleId?: string;
    employeeId?: string | null;
    isActive?: boolean;
  } & ScopeInput,
  meta: RequestMeta = {},
) {
  await assertScopeTargetsExist(db, patch);
  // Passwords are reset only through adminResetPassword (services/passwords.ts), which also handles sign-out.
  const [current] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  if (!current) throw new NotFoundError("User not found.");
  if (actor.id === id && patch.isActive === false) {
    throw new ValidationError("You cannot deactivate your own account.");
  }

  if (patch.employeeId) {
    const linked = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.employeeId, patch.employeeId), sql`${users.id} <> ${id}`))
      .limit(1);
    if (linked.length) throw new ConflictError("This crew member is already linked to a user account.");
  }

  await db
    .update(users)
    .set({
      name: patch.name ?? current.name,
      roleId: patch.roleId ?? current.roleId,
      employeeId: patch.employeeId !== undefined ? patch.employeeId : current.employeeId,
      isActive: patch.isActive ?? current.isActive,
      updatedAt: new Date(),
    })
    .where(eq(users.id, id));
  await saveUserScope(db, id, patch);

  await writeAudit(db, {
    actorId: actor.id,
    action: "user.updated",
    entityType: "user",
    entityId: id,
    summary: `Updated user ${current.email}.`,
    before: { ...current, passwordHash: "***" },
    after: patch,
    ...meta,
  });
  return { ok: true };
}

export async function updateRolePermissions(
  db: AppDatabase,
  actor: AuthUser,
  roleId: string,
  permissionKeys: string[],
  meta: RequestMeta = {},
) {
  const [role] = await db.select().from(roles).where(eq(roles.id, roleId)).limit(1);
  if (!role) throw new NotFoundError("Role not found.");
  if (role.key === "super_admin") {
    throw new ValidationError("Super Admin always has every permission and cannot be edited.");
  }

  const permissionRows = permissionKeys.length
    ? await db
        .select({ id: permissionsTable.id, key: permissionsTable.key })
        .from(permissionsTable)
        .where(inArray(permissionsTable.key, permissionKeys))
    : [];

  await db.transaction(async (tx) => {
    await tx.delete(rolePermissions).where(eq(rolePermissions.roleId, roleId));
    if (permissionRows.length) {
      await tx.insert(rolePermissions).values(
        permissionRows.map((permission) => ({ roleId, permissionId: permission.id })),
      );
    }
    await tx.update(roles).set({ updatedAt: new Date() }).where(eq(roles.id, roleId));
  });

  await writeAudit(db, {
    actorId: actor.id,
    action: "role.permissions_updated",
    entityType: "role",
    entityId: roleId,
    summary: `Updated permissions for ${role.name}.`,
    after: { permissionKeys },
    ...meta,
  });
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* Taxonomy                                                            */
/* ------------------------------------------------------------------ */

export async function createDepartment(
  db: AppDatabase,
  actor: AuthUser,
  input: { name: string; code: string; color: string; description?: string | null },
  meta: RequestMeta = {},
) {
  const [row] = await db.insert(departments).values(input).returning({ id: departments.id });
  await writeAudit(db, {
    actorId: actor.id,
    action: "department.created",
    entityType: "department",
    entityId: row.id,
    summary: `Created department ${input.name}.`,
    after: input,
    ...meta,
  });
  return row;
}

export async function updateDepartment(
  db: AppDatabase,
  actor: AuthUser,
  id: string,
  patch: { name?: string; code?: string; color?: string; description?: string | null },
  meta: RequestMeta = {},
) {
  const [current] = await db.select().from(departments).where(eq(departments.id, id)).limit(1);
  if (!current) throw new NotFoundError("Department not found.");
  await db
    .update(departments)
    .set({
      name: patch.name ?? current.name,
      code: patch.code ?? current.code,
      color: patch.color ?? current.color,
      description: patch.description !== undefined ? patch.description : current.description,
    })
    .where(eq(departments.id, id));
  await writeAudit(db, {
    actorId: actor.id,
    action: "department.updated",
    entityType: "department",
    entityId: id,
    summary: `Updated department ${current.name}.`,
    before: current,
    after: patch,
    ...meta,
  });
  return { ok: true };
}

export async function deleteDepartment(db: AppDatabase, actor: AuthUser, id: string, meta: RequestMeta = {}) {
  const [usage] = await db
    .select({ total: count() })
    .from(employees)
    .where(eq(employees.departmentId, id));
  if (Number(usage?.total ?? 0) > 0) {
    throw new ConflictError("Reassign the people in this department before deleting it.");
  }
  await db.delete(departments).where(eq(departments.id, id));
  await writeAudit(db, {
    actorId: actor.id,
    action: "department.deleted",
    entityType: "department",
    entityId: id,
    summary: "Deleted department.",
    ...meta,
  });
  return { ok: true };
}

export async function createDesignation(
  db: AppDatabase,
  actor: AuthUser,
  input: {
    name: string;
    category: string;
    color: string;
    description?: string | null;
    isManagerial?: boolean;
    departmentId?: string | null;
    levelId?: string | null;
  },
  meta: RequestMeta = {},
) {
  await assertDesignationNameFree(db, input.name, input.departmentId ?? null);
  const [row] = await db
    .insert(designations)
    .values({
      ...input,
      departmentId: input.departmentId ?? null,
      levelId: input.levelId ?? null,
      category: input.category as "technical",
      isManagerial: input.isManagerial ?? false,
    })
    .returning({ id: designations.id });
  await writeAudit(db, {
    actorId: actor.id,
    action: "designation.created",
    entityType: "designation",
    entityId: row.id,
    summary: `Created designation ${input.name}.`,
    after: input,
    ...meta,
  });
  return row;
}

export async function updateDesignation(
  db: AppDatabase,
  actor: AuthUser,
  id: string,
  patch: {
    name?: string;
    category?: string;
    color?: string;
    description?: string | null;
    isManagerial?: boolean;
    departmentId?: string | null;
    levelId?: string | null;
  },
  meta: RequestMeta = {},
) {
  const [current] = await db.select().from(designations).where(eq(designations.id, id)).limit(1);
  if (!current) throw new NotFoundError("Designation not found.");
  const nextName = patch.name ?? current.name;
  const nextDepartmentId = patch.departmentId !== undefined ? patch.departmentId : current.departmentId;
  if (nextName !== current.name || nextDepartmentId !== current.departmentId) {
    await assertDesignationNameFree(db, nextName, nextDepartmentId, id);
  }
  await db
    .update(designations)
    .set({
      name: nextName,
      departmentId: nextDepartmentId,
      levelId: patch.levelId !== undefined ? patch.levelId : current.levelId,
      category: (patch.category as "technical") ?? current.category,
      color: patch.color ?? current.color,
      description: patch.description !== undefined ? patch.description : current.description,
      isManagerial: patch.isManagerial ?? current.isManagerial,
    })
    .where(eq(designations.id, id));
  await writeAudit(db, {
    actorId: actor.id,
    action: "designation.updated",
    entityType: "designation",
    entityId: id,
    summary: `Updated designation ${current.name}.`,
    before: current,
    after: patch,
    ...meta,
  });
  return { ok: true };
}

export async function deleteDesignation(db: AppDatabase, actor: AuthUser, id: string, meta: RequestMeta = {}) {
  const [usage] = await db
    .select({ total: count() })
    .from(employees)
    .where(eq(employees.designationId, id));
  if (Number(usage?.total ?? 0) > 0) {
    throw new ConflictError("Reassign the people with this designation before deleting it.");
  }
  await db.delete(designations).where(eq(designations.id, id));
  await writeAudit(db, {
    actorId: actor.id,
    action: "designation.deleted",
    entityType: "designation",
    entityId: id,
    summary: "Deleted designation.",
    ...meta,
  });
  return { ok: true };
}

export async function createSkill(
  db: AppDatabase,
  actor: AuthUser,
  input: { name: string; category?: string },
  meta: RequestMeta = {},
) {
  const [row] = await db
    .insert(skills)
    .values({ name: input.name, category: input.category ?? "general" })
    .returning({ id: skills.id });
  await writeAudit(db, {
    actorId: actor.id,
    action: "skill.created",
    entityType: "skill",
    entityId: row.id,
    summary: `Created skill ${input.name}.`,
    after: input,
    ...meta,
  });
  return row;
}

export async function deleteSkill(db: AppDatabase, actor: AuthUser, id: string, meta: RequestMeta = {}) {
  await db.delete(skills).where(eq(skills.id, id));
  await writeAudit(db, {
    actorId: actor.id,
    action: "skill.deleted",
    entityType: "skill",
    entityId: id,
    summary: "Deleted skill.",
    ...meta,
  });
  return { ok: true };
}

export async function updateSettings(
  db: AppDatabase,
  actor: AuthUser,
  entries: Array<{ key: string; value: unknown }>,
  meta: RequestMeta = {},
) {
  for (const entry of entries) {
    await db
      .insert(settings)
      .values({ key: entry.key, value: entry.value, updatedById: actor.id, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: settings.key,
        set: { value: entry.value, updatedById: actor.id, updatedAt: new Date() },
      });
  }
  await writeAudit(db, {
    actorId: actor.id,
    action: "settings.updated",
    entityType: "workspace",
    entityId: null,
    summary: `Updated settings: ${entries.map((entry) => entry.key).join(", ")}.`,
    after: Object.fromEntries(entries.map((entry) => [entry.key, entry.value])),
    ...meta,
  });
  return { ok: true };
}

export async function listAuditLogs(
  db: AppDatabase,
  options: { page: number; pageSize: number; entityType?: string; actorId?: string },
) {
  const conditions = [];
  if (options.entityType) conditions.push(eq(auditLogs.entityType, options.entityType));
  if (options.actorId) conditions.push(eq(auditLogs.actorId, options.actorId));
  const where = conditions.length ? and(...conditions) : undefined;
  const [rows, totalRows] = await Promise.all([
    db
      .select({
        id: auditLogs.id,
        actorId: auditLogs.actorId,
        actorName: users.name,
        action: auditLogs.action,
        entityType: auditLogs.entityType,
        entityId: auditLogs.entityId,
        summary: auditLogs.summary,
        createdAt: auditLogs.createdAt,
      })
      .from(auditLogs)
      .leftJoin(users, eq(users.id, auditLogs.actorId))
      .where(where)
      .orderBy(desc(auditLogs.createdAt))
      .limit(options.pageSize)
      .offset((options.page - 1) * options.pageSize),
    db.select({ total: count() }).from(auditLogs).where(where),
  ]);
  const total = Number(totalRows[0]?.total ?? 0);
  return {
    items: rows.map((row) => ({
      ...row,
      createdAt: new Date(row.createdAt).toISOString(),
    })),
    page: options.page,
    pageSize: options.pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / options.pageSize)),
  };
}
