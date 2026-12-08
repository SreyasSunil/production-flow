import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { assertProjectAccess } from "@/server/authz";
import { ForbiddenError } from "@/lib/errors";
import { DEFAULT_ROLES, PERMISSIONS, ROLE_KEYS, hasPermission, isGlobalRole } from "@/lib/permissions";
import { createTestDb, insertRawAssignment, type TestContext } from "./helpers/fixtures";

let ctx: TestContext;

beforeAll(async () => {
  ctx = await createTestDb();
  // Staff the technician and the producer on project Beta.
  await insertRawAssignment(ctx.db, {
    projectId: ctx.fixtures.projectBId,
    employeeId: ctx.fixtures.activeEmployeeId,
    designationId: ctx.fixtures.designationId,
    startDate: "2030-02-01",
    endDate: "2030-02-28",
    userId: ctx.fixtures.userId,
  });
  await insertRawAssignment(ctx.db, {
    projectId: ctx.fixtures.projectBId,
    employeeId: ctx.fixtures.managerEmployeeId,
    designationId: ctx.fixtures.managerDesignationId,
    startDate: "2030-02-01",
    endDate: "2030-02-28",
    userId: ctx.fixtures.userId,
  });
});

afterAll(async () => {
  await ctx.close();
});

function actor(overrides: Partial<Parameters<typeof assertProjectAccess>[1]>) {
  return { ...ctx.fixtures.superAdmin, ...overrides };
}

describe("role permission model", () => {
  const role = (key: string) => DEFAULT_ROLES.find((entry) => entry.key === key)!;

  it("defines exactly Super Admin, HOD and Higher Authority", () => {
    expect(DEFAULT_ROLES.map((entry) => entry.key).sort()).toEqual(
      [ROLE_KEYS.SUPER_ADMIN, ROLE_KEYS.HOD, ROLE_KEYS.HIGHER_AUTHORITY].sort(),
    );
  });

  it("grants the super admin every defined permission", () => {
    const allKeys = PERMISSIONS.map((permission) => permission.key);
    expect([...role(ROLE_KEYS.SUPER_ADMIN).permissions].sort()).toEqual([...new Set(allKeys)].sort());
  });

  it("keeps access control (admin.*) with the super admin only", () => {
    for (const entry of DEFAULT_ROLES) {
      if (entry.key === ROLE_KEYS.SUPER_ADMIN) continue;
      const adminPermissions = entry.permissions.filter((key) => key.startsWith("admin."));
      expect(adminPermissions, `${entry.key} should not have admin rights`).toHaveLength(0);
    }
  });

  it("lets HODs run the whole workflow: crew, projects, allocations, overrides and reports", () => {
    const hod = role(ROLE_KEYS.HOD).permissions;
    for (const key of [
      "employees.create",
      "employees.update",
      "employees.delete",
      "employees.view_sensitive",
      "projects.create",
      "projects.update",
      "projects.archive",
      "assignments.create",
      "assignments.update",
      "assignments.delete",
      "assignments.override_conflicts",
      "availability.manage",
      "calendar.manage",
      "analytics.view",
      "exports.run",
    ]) {
      expect(hasPermission(hod, key), key).toBe(true);
    }
  });

  it("keeps Higher Authority read-only and hides document numbers from it", () => {
    const viewer = role(ROLE_KEYS.HIGHER_AUTHORITY).permissions;
    const writes = viewer.filter((key) => /\.(create|update|delete|archive|manage|override_conflicts)$/.test(key));
    expect(writes).toHaveLength(0);
    expect(hasPermission(viewer, "employees.view_sensitive")).toBe(false);
    expect(hasPermission(viewer, "calendar.view")).toBe(true);
    expect(hasPermission(viewer, "analytics.view")).toBe(true);
  });

  it("treats every login role as department-wide and unknown roles as scoped", () => {
    expect(isGlobalRole(ROLE_KEYS.SUPER_ADMIN)).toBe(true);
    expect(isGlobalRole(ROLE_KEYS.HOD)).toBe(true);
    expect(isGlobalRole(ROLE_KEYS.HIGHER_AUTHORITY)).toBe(true);
    expect(isGlobalRole("custom_role")).toBe(false);
  });

  it("defines unique permission keys", () => {
    const keys = PERMISSIONS.map((permission) => permission.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe("project-level authorization", () => {
  it("lets a global role access any project", async () => {
    const project = await assertProjectAccess(
      ctx.db,
      actor({ isGlobal: true, roleKey: ROLE_KEYS.HOD }),
      ctx.fixtures.projectAId,
      "manage",
    );
    expect(project.id).toBe(ctx.fixtures.projectAId);
  });

  it("denies access to an unrelated user with no team link", async () => {
    await expect(
      assertProjectAccess(
        ctx.db,
        actor({ id: ctx.fixtures.outsiderId, isGlobal: false, employeeId: null }),
        ctx.fixtures.projectAId,
        "view",
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("lets staffed team members view the project but not manage it", async () => {
    const viewer = actor({
      isGlobal: false,
      roleKey: "custom_viewer",
      employeeId: ctx.fixtures.activeEmployeeId,
    });

    await expect(assertProjectAccess(ctx.db, viewer, ctx.fixtures.projectBId, "view")).resolves.toBeTruthy();
    await expect(assertProjectAccess(ctx.db, viewer, ctx.fixtures.projectBId, "manage")).rejects.toBeInstanceOf(
      ForbiddenError,
    );
  });

  it("lets managerial team members manage the project", async () => {
    const manager = actor({
      isGlobal: false,
      roleKey: "custom_manager",
      employeeId: ctx.fixtures.managerEmployeeId,
    });

    await expect(assertProjectAccess(ctx.db, manager, ctx.fixtures.projectBId, "manage")).resolves.toBeTruthy();
  });

  it("returns not found for an unknown project id", async () => {
    await expect(
      assertProjectAccess(
        ctx.db,
        actor({ isGlobal: true }),
        "00000000-0000-0000-0000-000000000000",
        "view",
      ),
    ).rejects.toThrow(/not found/i);
  });
});
