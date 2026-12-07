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
  it("grants the super admin every defined permission", () => {
    const superAdmin = DEFAULT_ROLES.find((role) => role.key === ROLE_KEYS.SUPER_ADMIN);
    expect(superAdmin).toBeDefined();
    const allKeys = PERMISSIONS.map((permission) => permission.key);
    expect(superAdmin?.permissions.sort()).toEqual([...new Set(allKeys)].sort());
  });

  it("keeps administration permissions out of every non-admin role", () => {
    for (const role of DEFAULT_ROLES) {
      if (role.key === ROLE_KEYS.SUPER_ADMIN) continue;
      const adminPermissions = role.permissions.filter((key) => key.startsWith("admin."));
      expect(adminPermissions, `${role.key} should not have admin rights`).toHaveLength(0);
    }
  });

  it("keeps coordinators read-only", () => {
    const coordinator = DEFAULT_ROLES.find((role) => role.key === ROLE_KEYS.PROJECT_COORDINATOR);
    expect(coordinator).toBeDefined();
    expect(hasPermission(coordinator!.permissions, "assignments.create")).toBe(false);
    expect(hasPermission(coordinator!.permissions, "assignments.update")).toBe(false);
    expect(hasPermission(coordinator!.permissions, "projects.update")).toBe(false);
    expect(hasPermission(coordinator!.permissions, "calendar.view")).toBe(true);
  });

  it("only treats Super Admin and Management as global roles", () => {
    expect(isGlobalRole(ROLE_KEYS.SUPER_ADMIN)).toBe(true);
    expect(isGlobalRole(ROLE_KEYS.MANAGEMENT)).toBe(true);
    expect(isGlobalRole(ROLE_KEYS.PROJECT_MANAGER)).toBe(false);
    expect(isGlobalRole(ROLE_KEYS.PRODUCTION_MANAGER)).toBe(false);
    expect(isGlobalRole(ROLE_KEYS.PROJECT_COORDINATOR)).toBe(false);
  });

  it("gives production coordinators scheduling rights without admin access", () => {
    const coordinator = DEFAULT_ROLES.find((role) => role.key === ROLE_KEYS.PRODUCTION_COORDINATOR);
    expect(coordinator).toBeDefined();
    expect(hasPermission(coordinator!.permissions, "assignments.create")).toBe(true);
    expect(hasPermission(coordinator!.permissions, "calendar.manage")).toBe(true);
    expect(hasPermission(coordinator!.permissions, "availability.manage")).toBe(true);
    expect(hasPermission(coordinator!.permissions, "assignments.override_conflicts")).toBe(false);
    expect(hasPermission(coordinator!.permissions, "admin.users")).toBe(false);
  });

  it("orders production roles from project manager down to project coordinator", () => {
    const rank = (key: string) => DEFAULT_ROLES.find((role) => role.key === key)?.rank ?? 0;
    expect(rank(ROLE_KEYS.PROJECT_MANAGER)).toBeLessThan(rank(ROLE_KEYS.PRODUCTION_MANAGER));
    expect(rank(ROLE_KEYS.PRODUCTION_MANAGER)).toBeLessThan(rank(ROLE_KEYS.PRODUCTION_COORDINATOR));
    expect(rank(ROLE_KEYS.PRODUCTION_COORDINATOR)).toBeLessThan(rank(ROLE_KEYS.PROJECT_COORDINATOR));
  });

  it("defines unique permission keys", () => {
    const keys = PERMISSIONS.map((permission) => permission.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("gives production managers override rights only when explicitly modelled", () => {
    const productionManager = DEFAULT_ROLES.find((role) => role.key === ROLE_KEYS.PRODUCTION_MANAGER);
    // Documented policy: production managers must escalate double-bookings.
    expect(hasPermission(productionManager!.permissions, "assignments.override_conflicts")).toBe(false);
  });
});

describe("project-level authorization", () => {
  it("lets a global role access any project", async () => {
    const project = await assertProjectAccess(
      ctx.db,
      actor({ isGlobal: true, roleKey: ROLE_KEYS.MANAGEMENT }),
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
      roleKey: ROLE_KEYS.PROJECT_COORDINATOR,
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
      roleKey: ROLE_KEYS.PROJECT_MANAGER,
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
