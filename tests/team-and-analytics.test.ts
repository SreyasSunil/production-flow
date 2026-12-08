import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { employees, projectAssignments } from "@/server/db/schema";
import { deactivateEmployee, updateEmployee } from "@/server/services/employees";
import { getCalendar } from "@/server/services/calendar";
import { monthsInRange } from "@/server/services/analytics";
import { createTestDb, insertRawAssignment, type TestContext } from "./helpers/fixtures";

let ctx: TestContext;

beforeAll(async () => {
  ctx = await createTestDb();
});

afterAll(async () => {
  await ctx.close();
});

describe("analytics month buckets", () => {
  it("covers every month of the selected window, across a year boundary", () => {
    expect(monthsInRange("2026-09-09", "2027-03-08")).toEqual([
      "2026-09",
      "2026-10",
      "2026-11",
      "2026-12",
      "2027-01",
      "2027-02",
      "2027-03",
    ]);
  });

  it("returns a single month for a window inside one month", () => {
    expect(monthsInRange("2026-12-01", "2026-12-31")).toEqual(["2026-12"]);
  });
});

describe("deactivating a team member", () => {
  it("is refused while they still hold an upcoming booking, by DELETE or by status change", async () => {
    const { db, fixtures } = ctx;
    const bookingId = await insertRawAssignment(db, {
      projectId: fixtures.projectBId,
      employeeId: fixtures.managerEmployeeId,
      designationId: fixtures.managerDesignationId,
      startDate: "2030-02-05",
      endDate: "2030-02-10",
      userId: fixtures.userId,
    });

    await expect(deactivateEmployee(db, fixtures.superAdmin, fixtures.managerEmployeeId)).rejects.toMatchObject({
      status: 409,
    });
    await expect(
      updateEmployee(db, fixtures.superAdmin, fixtures.managerEmployeeId, { status: "inactive" }),
    ).rejects.toMatchObject({ status: 409 });

    const [still] = await db.select().from(employees).where(eq(employees.id, fixtures.managerEmployeeId));
    expect(still.status).not.toBe("inactive");

    // Once the booking is cancelled, deactivation goes through and history is kept.
    await db.update(projectAssignments).set({ status: "cancelled" }).where(eq(projectAssignments.id, bookingId));
    await expect(deactivateEmployee(db, fixtures.superAdmin, fixtures.managerEmployeeId)).resolves.toEqual({
      deactivated: true,
    });
  });

  it("still shows an inactive person on the calendar if they hold a booking in range", async () => {
    const { db, fixtures } = ctx;
    await insertRawAssignment(db, {
      projectId: fixtures.projectAId,
      employeeId: fixtures.activeEmployeeId,
      designationId: fixtures.designationId,
      startDate: "2030-01-22",
      endDate: "2030-01-25",
      userId: fixtures.userId,
    });
    // Simulate older data: someone made inactive while still booked.
    await db.update(employees).set({ status: "inactive" }).where(eq(employees.id, fixtures.activeEmployeeId));

    const calendar = await getCalendar(db, fixtures.superAdmin, {
      from: "2030-01-20",
      to: "2030-01-26",
      view: "resources",
    });
    expect(calendar.people.map((person) => person.id)).toContain(fixtures.activeEmployeeId);
  });
});
