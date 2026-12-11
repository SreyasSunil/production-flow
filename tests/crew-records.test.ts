import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { desc, eq } from "drizzle-orm";
import { auditLogs, crewLevels, designations, employees } from "@/server/db/schema";
import { getEmployeeDetail, listEmployees } from "@/server/services/employees";
import { createVisa, listExpiringVisas, listVisas, visaStatus } from "@/server/services/visas";
import {
  createBranch,
  createLevel,
  createVisaType,
  deleteBranch,
  deleteVisaType,
  listLevels,
  reorderLevels,
} from "@/server/services/crew-setup";
import { createDesignation } from "@/server/services/admin";
import { assertCrewAccess } from "@/server/scope";
import { addDaysOnly, todayDateOnly } from "@/lib/dates";
import { createTestDb, makeUser, type TestContext } from "./helpers/fixtures";

let ctx: TestContext;
let uaeId: string;
let ksaId: string;
const tag = () => Math.random().toString(36).slice(2, 6).toUpperCase();

beforeAll(async () => {
  ctx = await createTestDb();
  const { db, fixtures } = ctx;
  const suffix = tag();
  uaeId = (await createBranch(db, fixtures.superAdmin, { name: `UAE ${suffix}`, code: `AE${suffix}` })).id;
  ksaId = (await createBranch(db, fixtures.superAdmin, { name: `KSA ${suffix}`, code: `SA${suffix}` })).id;
  // Active and manager crew work in the UAE; the person on leave works in KSA.
  await db.update(employees).set({ branchId: uaeId }).where(eq(employees.id, fixtures.activeEmployeeId));
  await db.update(employees).set({ branchId: uaeId }).where(eq(employees.id, fixtures.managerEmployeeId));
  await db.update(employees).set({ branchId: ksaId }).where(eq(employees.id, fixtures.onLeaveEmployeeId));
});

afterAll(async () => {
  await ctx.close();
});

const today = todayDateOnly();

describe("crew scope", () => {
  it("only lists crew in the login's branches", async () => {
    const { db, fixtures } = ctx;
    const ksaOnly = makeUser({ crewScope: { departmentIds: null, branchIds: [ksaId] } });
    const result = await listEmployees(db, ksaOnly, { page: 1, pageSize: 50 });
    expect(result.items.map((item) => item.id)).toEqual([fixtures.onLeaveEmployeeId]);
  });

  it("hides crew outside the login's departments", async () => {
    const { db } = ctx;
    const otherDepartment = makeUser({
      crewScope: { departmentIds: ["00000000-0000-0000-0000-000000000000"], branchIds: null },
    });
    const result = await listEmployees(db, otherDepartment, { page: 1, pageSize: 50 });
    expect(result.items).toHaveLength(0);
  });

  it("treats out-of-scope crew as not found, so their existence is not revealed", async () => {
    const { db, fixtures } = ctx;
    const uaeOnly = makeUser({ crewScope: { departmentIds: null, branchIds: [uaeId] } });
    await expect(assertCrewAccess(db, uaeOnly, fixtures.onLeaveEmployeeId)).rejects.toThrow("Crew member not found.");
    await expect(getEmployeeDetail(db, uaeOnly, fixtures.onLeaveEmployeeId)).rejects.toThrow();
    await expect(assertCrewAccess(db, uaeOnly, fixtures.activeEmployeeId)).resolves.not.toThrow();
  });
});

describe("visa status", () => {
  it("is due on the earlier of expiry and re-entry, warning inside the type's alert window", () => {
    expect(visaStatus(addDaysOnly(today, 100), null, 30, today)).toMatchObject({ status: "valid", dueKind: "expiry" });
    expect(visaStatus(addDaysOnly(today, 100), null, 120, today)).toMatchObject({ status: "expiring", daysToExpiry: 100 });
    expect(visaStatus(addDaysOnly(today, 300), addDaysOnly(today, 10), 30, today)).toMatchObject({
      status: "expiring",
      dueKind: "re_entry",
      daysToExpiry: 10,
    });
    expect(visaStatus(addDaysOnly(today, -2), null, 30, today)).toMatchObject({ status: "expired", daysToExpiry: -2 });
    expect(visaStatus(null, null, 30, today)).toMatchObject({ status: "no_expiry", dueDate: null });
  });
});

describe("visas", () => {
  it("fills the expiry from the type's validity, lists expiring visas in scope and keeps links out of the audit log", async () => {
    const { db, fixtures } = ctx;
    const type = await createVisaType(db, fixtures.superAdmin, {
      name: `Visit visa ${tag()}`,
      validityDays: 90,
      alertDays: 30,
      entries: "single",
    });
    const issuedOn = addDaysOnly(today, -80);
    const link = "https://example.sharepoint.com/visa-secret-scan.pdf";
    const visa = await createVisa(db, fixtures.superAdmin, fixtures.activeEmployeeId, {
      visaTypeId: type.id,
      issuedOn,
      link,
    });
    expect(visa.expiresOn).toBe(addDaysOnly(issuedOn, 89));
    expect(visa.status).toBe("expiring");

    const [audit] = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(1);
    expect(audit.action).toBe("employee.visa_added");
    expect(JSON.stringify(audit)).not.toContain("visa-secret-scan");

    const viewer = { ...fixtures.superAdmin, permissions: [] as string[] };
    const [forViewer] = await listVisas(db, viewer, fixtures.activeEmployeeId);
    expect(forViewer.linkHidden).toBe(true);

    expect((await listExpiringVisas(db, fixtures.superAdmin)).some((item) => item.id === visa.id)).toBe(true);
    const ksaOnly = makeUser({ crewScope: { departmentIds: null, branchIds: [ksaId] } });
    expect((await listExpiringVisas(db, ksaOnly)).some((item) => item.id === visa.id)).toBe(false);

    // A visa type someone holds can only be switched off.
    await expect(deleteVisaType(db, fixtures.superAdmin, type.id)).rejects.toThrow();
  });
});

describe("crew setup", () => {
  it("refuses to delete a branch that still has crew", async () => {
    const { db, fixtures } = ctx;
    await expect(deleteBranch(db, fixtures.superAdmin, ksaId)).rejects.toThrow(/switch the branch off/);
  });

  it("reorders levels and sorts crew by level", async () => {
    const { db, fixtures } = ctx;
    const senior = await createLevel(db, fixtures.superAdmin, { name: `Senior ${tag()}` });
    const junior = await createLevel(db, fixtures.superAdmin, { name: `Junior ${tag()}` });
    const ids = (await listLevels(db)).map((level) => level.id);
    // Put the new "senior" level on top, ahead of every default level.
    await reorderLevels(db, fixtures.superAdmin, [senior.id, ...ids.filter((id) => id !== senior.id)]);
    const ranked = await db.select().from(crewLevels);
    const rankOf = (id: string) => ranked.find((level) => level.id === id)!.rank;
    expect(rankOf(senior.id)).toBeLessThan(rankOf(junior.id));

    // The manager's title is junior and the technician's is senior, so the technician lists first.
    await db.update(designations).set({ levelId: junior.id }).where(eq(designations.id, fixtures.managerDesignationId));
    await db.update(designations).set({ levelId: senior.id }).where(eq(designations.id, fixtures.designationId));
    const uaeOnly = makeUser({ crewScope: { departmentIds: null, branchIds: [uaeId] } });
    const result = await listEmployees(db, uaeOnly, { page: 1, pageSize: 50 });
    expect(result.items.map((item) => item.id)).toEqual([fixtures.activeEmployeeId, fixtures.managerEmployeeId]);
  });

  it("allows the same job title in different departments but not twice in one", async () => {
    const { db, fixtures } = ctx;
    const name = `Rigger ${tag()}`;
    const base = { name, category: "technical", color: "#000000" };
    await createDesignation(db, fixtures.superAdmin, { ...base, departmentId: fixtures.departmentId });
    await createDesignation(db, fixtures.superAdmin, { ...base, departmentId: null });
    await expect(createDesignation(db, fixtures.superAdmin, { ...base, departmentId: fixtures.departmentId })).rejects.toThrow();
    await expect(createDesignation(db, fixtures.superAdmin, { ...base, departmentId: null })).rejects.toThrow();
  });
});
