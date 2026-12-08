import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { permissions, rolePermissions, roles, users } from "@/server/db/schema";
import { syncRoles } from "@/server/roles-sync";
import { PERMISSIONS, ROLE_KEYS } from "@/lib/permissions";
import { createTestDb, type TestContext } from "./helpers/fixtures";

let ctx: TestContext;

beforeAll(async () => {
  ctx = await createTestDb();
});

afterAll(async () => {
  await ctx.close();
});

describe("syncRoles", () => {
  it("moves users off legacy roles to read-only Higher Authority and is safe to re-run", async () => {
    const { db } = ctx;
    const [legacy] = await db
      .insert(roles)
      .values({ key: "project_coordinator", name: "Project Coordinator", isSystem: true, rank: 50 })
      .returning({ id: roles.id });
    const [legacyUser] = await db
      .insert(users)
      .values({ email: "legacy@example.test", name: "Legacy", passwordHash: "scrypt:x:x", roleId: legacy.id })
      .returning({ id: users.id });

    const first = await syncRoles(db);
    expect(first.removedLegacyRoles).toEqual(["project_coordinator"]);
    const second = await syncRoles(db);
    expect(second.removedLegacyRoles).toEqual([]);

    const [moved] = await db
      .select({ key: roles.key })
      .from(users)
      .innerJoin(roles, eq(roles.id, users.roleId))
      .where(eq(users.id, legacyUser.id));
    expect(moved.key).toBe(ROLE_KEYS.HIGHER_AUTHORITY);

    // Super Admin holds the complete catalog.
    const superAdminKeys = await db
      .select({ key: permissions.key })
      .from(rolePermissions)
      .innerJoin(roles, eq(roles.id, rolePermissions.roleId))
      .innerJoin(permissions, eq(permissions.id, rolePermissions.permissionId))
      .where(eq(roles.key, ROLE_KEYS.SUPER_ADMIN));
    expect(superAdminKeys.map((row) => row.key).sort()).toEqual(PERMISSIONS.map((p) => p.key).sort());
  });
});
