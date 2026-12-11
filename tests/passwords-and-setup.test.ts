import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { auditLogs, roles, sessions, settings, users } from "@/server/db/schema";
import { createStandaloneDb, type AppDatabase } from "@/server/db/client";
import { hashPassword, verifyPassword } from "@/lib/password";
import { adminResetPassword, changeOwnPassword } from "@/server/services/passwords";
import { isSetupNeeded, runFirstRunSetup } from "@/server/services/setup";
import { createUser } from "@/server/services/admin";
import { configProblems } from "@/server/config";
import { parseAppEnv } from "@/lib/env";
import { createTestDb, makeUser, type TestContext } from "./helpers/fixtures";

let ctx: TestContext;

beforeAll(async () => {
  ctx = await createTestDb();
});

afterAll(async () => {
  await ctx.close();
});

let counter = 0;
async function makeAccount(db: AppDatabase, password: string, extra: Partial<typeof users.$inferInsert> = {}) {
  counter += 1;
  const [role] = await db.select({ id: roles.id }).from(roles).limit(1);
  const roleId =
    role?.id ??
    (await db.insert(roles).values({ key: `r${counter}`, name: `Role ${counter}` }).returning({ id: roles.id }))[0].id;
  const [row] = await db
    .insert(users)
    .values({
      email: `person${counter}-${Date.now()}@example.test`,
      name: `Person ${counter}`,
      passwordHash: hashPassword(password),
      roleId,
      ...extra,
    })
    .returning({ id: users.id, email: users.email, name: users.name, roleId: users.roleId });
  return row;
}

async function addSession(db: AppDatabase, userId: string, tokenHash: string) {
  await db.insert(sessions).values({ userId, tokenHash, expiresAt: new Date(Date.now() + 86_400_000) });
}

describe("changeOwnPassword", () => {
  it("rejects a wrong current password and a password that isn't new", async () => {
    const { db } = ctx;
    const account = await makeAccount(db, "OldPassword1");
    const actor = makeUser({ id: account.id, email: account.email, name: account.name });

    await expect(
      changeOwnPassword(db, actor, { currentPassword: "nope", newPassword: "BrandNew123" }, null),
    ).rejects.toThrow(/current password is incorrect/i);
    await expect(
      changeOwnPassword(db, actor, { currentPassword: "OldPassword1", newPassword: "OldPassword1" }, null),
    ).rejects.toThrow(/different/i);
  });

  it("keeps this device signed in, signs out the others and clears a pending reset", async () => {
    const { db } = ctx;
    const account = await makeAccount(db, "TempPassword9", { mustChangePassword: true });
    await addSession(db, account.id, `keep-${account.id}`);
    await addSession(db, account.id, `other-a-${account.id}`);
    await addSession(db, account.id, `other-b-${account.id}`);
    const actor = makeUser({ id: account.id, email: account.email, name: account.name, mustChangePassword: true });

    const result = await changeOwnPassword(
      db,
      actor,
      { currentPassword: "TempPassword9", newPassword: "MyOwnSecret42" },
      `keep-${account.id}`,
    );
    expect(result.otherSessionsSignedOut).toBe(2);

    const remaining = await db.select({ tokenHash: sessions.tokenHash }).from(sessions).where(eq(sessions.userId, account.id));
    expect(remaining.map((row) => row.tokenHash)).toEqual([`keep-${account.id}`]);

    const [after] = await db.select().from(users).where(eq(users.id, account.id));
    expect(after.mustChangePassword).toBe(false);
    expect(after.passwordChangedAt).not.toBeNull();
    expect(verifyPassword("MyOwnSecret42", after.passwordHash)).toBe(true);
  });
});

describe("adminResetPassword", () => {
  it("sets a temporary password, signs the person out everywhere and never logs the password", async () => {
    const { db, fixtures } = ctx;
    const account = await makeAccount(db, "Forgotten123");
    await addSession(db, account.id, `s1-${account.id}`);
    await addSession(db, account.id, `s2-${account.id}`);

    const result = await adminResetPassword(db, fixtures.superAdmin, account.id, {
      password: "Temporary456",
      requireChange: true,
      signOutEverywhere: true,
    });
    expect(result.sessionsSignedOut).toBe(2);

    const [after] = await db.select().from(users).where(eq(users.id, account.id));
    expect(after.mustChangePassword).toBe(true);
    expect(verifyPassword("Temporary456", after.passwordHash)).toBe(true);
    expect(await db.select().from(sessions).where(eq(sessions.userId, account.id))).toHaveLength(0);

    const audit = await db.select().from(auditLogs).where(eq(auditLogs.entityId, account.id));
    const entry = audit.find((row) => row.action === "user.password_reset");
    expect(entry).toBeTruthy();
    expect(JSON.stringify(entry)).not.toContain("Temporary456");
  });

  it("can leave sessions alone and skip the forced change when the admin chooses", async () => {
    const { db, fixtures } = ctx;
    const account = await makeAccount(db, "Forgotten123");
    await addSession(db, account.id, `stay-${account.id}`);
    await adminResetPassword(db, fixtures.superAdmin, account.id, {
      password: "Temporary789",
      requireChange: false,
      signOutEverywhere: false,
    });
    const [after] = await db.select().from(users).where(eq(users.id, account.id));
    expect(after.mustChangePassword).toBe(false);
    expect(await db.select().from(sessions).where(eq(sessions.userId, account.id))).toHaveLength(1);
  });

  it("won't reset the admin's own password (that goes through My profile)", async () => {
    const { db, fixtures } = ctx;
    await expect(
      adminResetPassword(db, fixtures.superAdmin, fixtures.superAdmin.id, {
        password: "Whatever123",
        requireChange: true,
        signOutEverywhere: true,
      }),
    ).rejects.toThrow(/My profile/);
  });
});

describe("createUser", () => {
  it("asks new users to choose their own password unless the admin opts out", async () => {
    const { db, fixtures } = ctx;
    const [role] = await db.select({ id: roles.id }).from(roles).limit(1);
    const forced = await createUser(db, fixtures.superAdmin, {
      name: "New Person",
      email: `new-${Date.now()}@example.test`,
      password: "FirstPass123",
      roleId: role.id,
    });
    const optedOut = await createUser(db, fixtures.superAdmin, {
      name: "Other Person",
      email: `other-${Date.now()}@example.test`,
      password: "FirstPass123",
      roleId: role.id,
      requireChange: false,
    });
    const [a] = await db.select().from(users).where(eq(users.id, forced.id));
    const [b] = await db.select().from(users).where(eq(users.id, optedOut.id));
    expect(a.mustChangePassword).toBe(true);
    expect(b.mustChangePassword).toBe(false);
  });
});

describe("first-run setup", () => {
  it("creates the first Super Admin once, then closes for good", async () => {
    // A separate, empty database: setup only exists while there are no users at all.
    const fresh = await createStandaloneDb();
    try {
      expect(await isSetupNeeded(fresh.db)).toBe(true);
      const { userId } = await runFirstRunSetup(fresh.db, {
        companyName: "Northwind Events",
        name: "Ada Admin",
        email: "Ada@Example.test",
        password: "SetupPass123",
      });

      const [admin] = await fresh.db
        .select({ email: users.email, roleKey: roles.key, mustChange: users.mustChangePassword })
        .from(users)
        .innerJoin(roles, eq(roles.id, users.roleId))
        .where(eq(users.id, userId));
      expect(admin).toEqual({ email: "ada@example.test", roleKey: "super_admin", mustChange: false });

      const [workspace] = await fresh.db.select().from(settings).where(eq(settings.key, "workspace"));
      expect((workspace.value as { companyName: string }).companyName).toBe("Northwind Events");

      expect(await isSetupNeeded(fresh.db)).toBe(false);
      await expect(
        runFirstRunSetup(fresh.db, {
          companyName: "Intruder Ltd",
          name: "Mallory",
          email: "mallory@example.test",
          password: "Sneaky12345",
        }),
      ).rejects.toThrow(/already set up/);
    } finally {
      await fresh.close();
    }
  });
});

describe("environment safety checks", () => {
  it("reads the environment name forgivingly", () => {
    expect(parseAppEnv(undefined)).toBe("local");
    expect(parseAppEnv("Demo")).toBe("demo");
    expect(parseAppEnv("staging")).toBe("demo");
    expect(parseAppEnv("production")).toBe("live");
    expect(parseAppEnv("live")).toBe("live");
  });

  it("refuses to run live on the embedded database or with a placeholder secret", () => {
    expect(configProblems("local", {})).toEqual([]);
    expect(configProblems("live", {})).toEqual([
      "DATABASE_URL must point to a hosted PostgreSQL database.",
      "AUTH_SECRET is missing or still a placeholder.",
    ]);
    expect(
      configProblems("live", {
        DATABASE_URL: "postgres://db.example/crewflow",
        AUTH_SECRET: "change-me-to-a-long-random-string-in-production",
      }),
    ).toEqual(["AUTH_SECRET is missing or still a placeholder."]);
    expect(configProblems("live", { DATABASE_URL: "postgres://db.example/crewflow", AUTH_SECRET: "short" })).toEqual([
      "AUTH_SECRET must be at least 32 characters.",
    ]);
    expect(
      configProblems("live", {
        DATABASE_URL: "postgres://db.example/crewflow",
        AUTH_SECRET: "a".repeat(48),
      }),
    ).toEqual([]);
    // Demo needs a real database but may run on a simple secret.
    expect(configProblems("demo", { AUTH_SECRET: "short" })).toEqual([
      "DATABASE_URL must point to a hosted PostgreSQL database.",
    ]);
  });
});
