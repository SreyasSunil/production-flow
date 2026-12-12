import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { crewLegends, crewTrips, employees, permissions, projects, rolePermissions, roles, settings } from "@/server/db/schema";
import { createBranch, createLegend, createVisaType, deleteLegend, listLegends, updateLegend } from "@/server/services/crew-setup";
import { createVisa } from "@/server/services/visas";
import { cancelAssignment, createAssignment, updateAssignment } from "@/server/services/assignments";
import { createTrip, dayCounters, deleteTrip, listTrips, previewTrip, updateTrip, visaUsageByVisa } from "@/server/services/travel";
import { getBoard, setBoardCells } from "@/server/services/board";
import { syncRoles } from "@/server/roles-sync";
import { ConflictError } from "@/lib/errors";
import { ROLE_KEYS } from "@/lib/permissions";
import { createTestDb, makeUser, type TestContext } from "./helpers/fixtures";

/*
 * The visa day counter: days in a country add up across trips on the same visa (KSA-1…KSA-4, then
 * KSA-5… on the next trip) up to the visa type's allowed days, where bookings stop.
 */

let ctx: TestContext;
let visaId: string;
const tag = () => Math.random().toString(36).slice(2, 6).toUpperCase();

beforeAll(async () => {
  ctx = await createTestDb();
  const { db, fixtures } = ctx;
  const suffix = tag();
  const uae = await createBranch(db, fixtures.superAdmin, { name: `UAE ${suffix}`, code: `AE${suffix}`, country: "UAE" });
  await db.update(employees).set({ branchId: uae.id });
  // Project Alpha (January 2030) is a job in Saudi Arabia with its own board code.
  await db.update(projects).set({ country: "Saudi Arabia", boardCode: "ALPHA" }).where(eq(projects.id, fixtures.projectAId));

  const type = await createVisaType(db, fixtures.superAdmin, {
    name: `KSA visit ${suffix}`,
    country: "KSA",
    entries: "multiple",
    allowedDays: 10,
    stayWarnDays: 3,
  });
  const visa = await createVisa(db, fixtures.superAdmin, fixtures.activeEmployeeId, {
    visaTypeId: type.id,
    issuedOn: "2029-12-01",
    expiresOn: "2030-12-31",
  });
  visaId = visa.id;
});

afterAll(async () => {
  await ctx.close();
});

async function autoTripFor(assignmentId: string) {
  const [trip] = await ctx.db.select().from(crewTrips).where(eq(crewTrips.assignmentId, assignmentId));
  return trip;
}

describe("trips and the visa day counter", () => {
  let bookingId: string;

  it("adds a trip when someone is booked on a job in another country", async () => {
    const { db, fixtures } = ctx;
    const booking = await createAssignment(db, fixtures.superAdmin, {
      projectId: fixtures.projectAId,
      employeeId: fixtures.activeEmployeeId,
      designationId: fixtures.designationId,
      startDate: "2030-01-03",
      endDate: "2030-01-05",
    });
    bookingId = booking.id;
    const trip = await autoTripFor(booking.id);
    expect(trip).toMatchObject({ country: "Saudi Arabia", entryDate: "2030-01-03", exitDate: "2030-01-05", autoManaged: true });
    expect(trip.employeeVisaId).toBe(visaId);
  });

  it("keeps counting on the next trip with the same visa, arrival and leaving days included", async () => {
    const { db, fixtures } = ctx;
    await createTrip(db, fixtures.superAdmin, {
      employeeId: fixtures.activeEmployeeId,
      country: "Saudi Arabia",
      entryDate: "2030-01-20",
      exitDate: "2030-01-22",
    });
    const counters = (await dayCounters(db, [fixtures.activeEmployeeId], "2030-01-01", "2030-01-31")).get(fixtures.activeEmployeeId)!;
    expect(counters.get("2030-01-03")).toMatchObject({ short: "KSA", n: 1, isEntry: true });
    expect(counters.get("2030-01-05")).toMatchObject({ n: 3, isExit: true });
    expect(counters.get("2030-01-20")).toMatchObject({ n: 4 });
    expect(counters.get("2030-01-22")).toMatchObject({ n: 6 });
    expect(counters.has("2030-01-10")).toBe(false);
    const usage = (await visaUsageByVisa(db, [fixtures.activeEmployeeId])).get(visaId)!;
    expect(usage).toMatchObject({ allowedDays: 10, usedDays: 6, remainingDays: 4, status: "ok" });
  });

  it("warns as the allowed days run low and stops a trip that goes past them", async () => {
    const { db, fixtures } = ctx;
    const base = { employeeId: fixtures.activeEmployeeId, country: "Saudi Arabia" };
    const low = await previewTrip(db, fixtures.superAdmin, { ...base, entryDate: "2030-02-10", exitDate: "2030-02-11" });
    expect(low.conflicts.map((conflict) => conflict.severity)).toEqual(["warning"]);
    const over = await previewTrip(db, fixtures.superAdmin, { ...base, entryDate: "2030-02-10", exitDate: "2030-02-14" });
    expect(over.conflicts.some((conflict) => conflict.severity === "error")).toBe(true);

    const noOverride = makeUser({ permissions: [] });
    await expect(createTrip(db, noOverride, { ...base, entryDate: "2030-02-10", exitDate: "2030-02-14" })).rejects.toBeInstanceOf(ConflictError);
    // A manager can approve it, with a written reason that stays on the trip.
    const approved = await createTrip(db, fixtures.superAdmin, {
      ...base,
      entryDate: "2030-02-10",
      exitDate: "2030-02-14",
      overrideConflicts: true,
      overrideReason: "New visa already applied for",
    });
    const [saved] = await db.select().from(crewTrips).where(eq(crewTrips.id, approved.id));
    expect(saved.overrideReason).toBe("New visa already applied for");
    const usage = (await visaUsageByVisa(db, [fixtures.activeEmployeeId])).get(visaId)!;
    expect(usage).toMatchObject({ usedDays: 11, status: "over" });
    await deleteTrip(db, fixtures.superAdmin, approved.id);
  });

  it("refuses a second entry on a single-entry visa and a trip after the visa expires", async () => {
    const { db, fixtures } = ctx;
    const single = await createVisaType(db, fixtures.superAdmin, { name: `KSA single ${tag()}`, country: "Saudi Arabia", entries: "single", allowedDays: 30 });
    await createVisa(db, fixtures.superAdmin, fixtures.managerEmployeeId, { visaTypeId: single.id, issuedOn: "2030-01-01", expiresOn: "2030-03-31" });
    const base = { employeeId: fixtures.managerEmployeeId, country: "Saudi Arabia" };
    await createTrip(db, fixtures.superAdmin, { ...base, entryDate: "2030-01-10", exitDate: "2030-01-12" });
    const again = await previewTrip(db, fixtures.superAdmin, { ...base, entryDate: "2030-02-01", exitDate: "2030-02-03" });
    expect(again.conflicts.find((conflict) => conflict.severity === "error")?.message).toMatch(/single entry/i);
    const late = await previewTrip(db, fixtures.superAdmin, { ...base, entryDate: "2030-05-01", exitDate: "2030-05-03" });
    expect(late.conflicts.some((conflict) => conflict.severity !== "info")).toBe(true);
  });

  it("moves the trip with its booking until someone edits it by hand, and removes it when the booking is cancelled", async () => {
    const { db, fixtures } = ctx;
    await updateAssignment(db, fixtures.superAdmin, bookingId, { endDate: "2030-01-06", reason: "Extra show day" });
    expect((await autoTripFor(bookingId)).exitDate).toBe("2030-01-06");

    const trip = await autoTripFor(bookingId);
    await updateTrip(db, fixtures.superAdmin, trip.id, { entryDate: "2030-01-02" });
    await updateAssignment(db, fixtures.superAdmin, bookingId, { endDate: "2030-01-07", reason: "Another extra day" });
    const edited = await autoTripFor(bookingId);
    expect(edited).toMatchObject({ autoManaged: false, entryDate: "2030-01-02", exitDate: "2030-01-06" });

    // Put it back under the booking's control, then cancel the booking.
    await db.update(crewTrips).set({ autoManaged: true }).where(eq(crewTrips.id, edited.id));
    await cancelAssignment(db, fixtures.superAdmin, bookingId, "Client cancelled");
    expect(await autoTripFor(bookingId)).toBeUndefined();
  });

  it("only lists trips for crew the login looks after", async () => {
    const { db, fixtures } = ctx;
    const nobody = makeUser({ crewScope: { departmentIds: ["00000000-0000-0000-0000-000000000000"], branchIds: null } });
    expect(await listTrips(db, nobody, {})).toHaveLength(0);
    expect((await listTrips(db, fixtures.superAdmin, {})).length).toBeGreaterThan(0);
  });
});

describe("status board", () => {
  it("shows typed codes over trips, jobs and leave, and keeps the visa counter", async () => {
    const { db, fixtures } = ctx;
    const booking = await createAssignment(db, fixtures.superAdmin, {
      projectId: fixtures.projectAId,
      employeeId: fixtures.activeEmployeeId,
      designationId: fixtures.designationId,
      startDate: "2030-01-25",
      endDate: "2030-01-27",
    });
    const filters = { from: "2030-01-01", to: "2030-01-31", page: 1, pageSize: 50 };
    let board = await getBoard(db, fixtures.superAdmin, filters);
    const row = () => board.cells[fixtures.activeEmployeeId];
    // Only the 20–22 Jan trip is still on the visa (3 days), so this job starts on day 4.
    expect(row()["2030-01-25"]).toMatchObject({ code: "ARRIVING", source: "trip", counter: "KSA-4" });
    expect(row()["2030-01-26"]).toMatchObject({ code: "ALPHA", source: "job", category: "work", counter: "KSA-5" });
    expect(row()["2030-01-27"]).toMatchObject({ code: "RETURN", counter: "KSA-6" });
    expect(board.totals["2030-01-26"].work).toBeGreaterThanOrEqual(1);

    const [wh] = await db.select().from(crewLegends).where(eq(crewLegends.code, "WH"));
    await setBoardCells(db, fixtures.superAdmin, {
      employeeIds: [fixtures.activeEmployeeId],
      startDate: "2030-01-26",
      endDate: "2030-01-26",
      legendId: wh.id,
      note: "Prep in the Riyadh store",
    });
    board = await getBoard(db, fixtures.superAdmin, filters);
    expect(row()["2030-01-26"]).toMatchObject({ code: "WH", source: "manual", autoCode: "ALPHA", counter: "KSA-5", note: "Prep in the Riyadh store" });
    expect(board.totals["2030-01-26"].warehouse).toBeGreaterThanOrEqual(1);

    await setBoardCells(db, fixtures.superAdmin, {
      employeeIds: [fixtures.activeEmployeeId],
      startDate: "2030-01-26",
      endDate: "2030-01-26",
      legendId: null,
    });
    board = await getBoard(db, fixtures.superAdmin, filters);
    expect(row()["2030-01-26"].code).toBe("ALPHA");
    await cancelAssignment(db, fixtures.superAdmin, booking.id, "Test clean-up");
  });

  it("won't load more than two months at once or type onto crew outside the login's scope", async () => {
    const { db, fixtures } = ctx;
    await expect(getBoard(db, fixtures.superAdmin, { from: "2030-01-01", to: "2030-04-01", page: 1, pageSize: 50 })).rejects.toThrow(/at most/);
    const [off] = await db.select().from(crewLegends).where(eq(crewLegends.code, "OFF"));
    const nobody = makeUser({ crewScope: { departmentIds: ["00000000-0000-0000-0000-000000000000"], branchIds: null } });
    await expect(
      setBoardCells(db, nobody, { employeeIds: [fixtures.activeEmployeeId], startDate: "2030-01-02", endDate: "2030-01-02", legendId: off.id }),
    ).rejects.toThrow("Crew member not found.");
  });
});

describe("board codes", () => {
  it("comes with the default codes and protects the ones CrewFlow fills in", async () => {
    const { db, fixtures } = ctx;
    const codes = (await listLegends(db)).map((legend) => legend.code);
    expect(codes).toEqual(expect.arrayContaining(["WH", "OFF", "SICK", "LEAVE", "TRAVEL", "ARRIVING", "RETURN"]));
    const [leave] = await db.select().from(crewLegends).where(eq(crewLegends.code, "LEAVE"));
    await expect(deleteLegend(db, fixtures.superAdmin, leave.id)).rejects.toThrow(/filled in by CrewFlow/);
    await expect(updateLegend(db, fixtures.superAdmin, leave.id, { isActive: false })).rejects.toThrow(/can't be switched off/);
    await expect(createLegend(db, fixtures.superAdmin, { code: "wh", name: "Duplicate" })).rejects.toThrow(/already in use/);
  });

  it("can only delete a code that isn't on the board yet", async () => {
    const { db, fixtures } = ctx;
    const code = await createLegend(db, fixtures.superAdmin, { code: `T${tag()}`, name: "Test code", category: "other" });
    await setBoardCells(db, fixtures.superAdmin, {
      employeeIds: [fixtures.managerEmployeeId],
      startDate: "2030-06-01",
      endDate: "2030-06-02",
      legendId: code.id,
    });
    await expect(deleteLegend(db, fixtures.superAdmin, code.id)).rejects.toThrow(/Switch it off instead/);
    await setBoardCells(db, fixtures.superAdmin, { employeeIds: [fixtures.managerEmployeeId], startDate: "2030-06-01", endDate: "2030-06-02", legendId: null });
    await expect(deleteLegend(db, fixtures.superAdmin, code.id)).resolves.toEqual({ ok: true });
  });
});

describe("new permissions on upgrade", () => {
  it("gives an existing Head of Department role the 2.2 permissions once, then respects an admin's choice", async () => {
    const { db } = ctx;
    await syncRoles(db);
    const [hod] = await db.select({ id: roles.id }).from(roles).where(eq(roles.key, ROLE_KEYS.HOD));
    const [boardKey] = await db.select({ id: permissions.id }).from(permissions).where(eq(permissions.key, "board.update"));
    const hasIt = async () =>
      (await db.select().from(rolePermissions).where(and(eq(rolePermissions.roleId, hod.id), eq(rolePermissions.permissionId, boardKey.id)))).length === 1;

    // An admin took it away: a later start-up must not hand it back.
    await db.delete(rolePermissions).where(and(eq(rolePermissions.roleId, hod.id), eq(rolePermissions.permissionId, boardKey.id)));
    await syncRoles(db);
    expect(await hasIt()).toBe(false);

    // A database from before 2.2 has no record of known keys, so the new key is granted once.
    await db.delete(settings).where(eq(settings.key, "roles.known_permission_keys"));
    await syncRoles(db);
    expect(await hasIt()).toBe(true);
  });
});
