import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { detectConflicts, hasBlockingConflicts } from "@/server/assignments/conflicts";
import { employeeAvailability } from "@/server/db/schema";
import { createTestDb, insertRawAssignment, type TestContext } from "./helpers/fixtures";

let ctx: TestContext;

beforeAll(async () => {
  ctx = await createTestDb();
});

afterAll(async () => {
  await ctx.close();
});

describe("conflict detection engine", () => {
  it("returns no conflicts for a clean allocation inside the project window", async () => {
    const conflicts = await detectConflicts(ctx.db, {
      employeeId: ctx.fixtures.activeEmployeeId,
      projectId: ctx.fixtures.projectAId,
      startDate: "2030-01-05",
      endDate: "2030-01-10",
      designationId: ctx.fixtures.designationId,
    });
    expect(conflicts).toHaveLength(0);
    expect(hasBlockingConflicts(conflicts)).toBe(false);
  });

  it("flags a double-booking as a blocking overlap", async () => {
    await insertRawAssignment(ctx.db, {
      projectId: ctx.fixtures.projectAId,
      employeeId: ctx.fixtures.activeEmployeeId,
      designationId: ctx.fixtures.designationId,
      startDate: "2030-01-10",
      endDate: "2030-01-20",
      userId: ctx.fixtures.userId,
    });

    const conflicts = await detectConflicts(ctx.db, {
      employeeId: ctx.fixtures.activeEmployeeId,
      projectId: ctx.fixtures.projectBId,
      startDate: "2030-01-15",
      endDate: "2030-01-25",
      designationId: ctx.fixtures.designationId,
    });

    const overlap = conflicts.find((conflict) => conflict.type === "overlap");
    expect(overlap).toBeDefined();
    expect(overlap?.severity).toBe("error");
    expect(hasBlockingConflicts(conflicts)).toBe(true);
  });

  it("does not treat a cancelled assignment as an overlap", async () => {
    await insertRawAssignment(ctx.db, {
      projectId: ctx.fixtures.projectBId,
      employeeId: ctx.fixtures.managerEmployeeId,
      designationId: ctx.fixtures.managerDesignationId,
      startDate: "2030-02-01",
      endDate: "2030-02-10",
      status: "cancelled",
      userId: ctx.fixtures.userId,
    });

    const conflicts = await detectConflicts(ctx.db, {
      employeeId: ctx.fixtures.managerEmployeeId,
      projectId: ctx.fixtures.projectBId,
      startDate: "2030-02-02",
      endDate: "2030-02-05",
      designationId: ctx.fixtures.managerDesignationId,
    });

    expect(conflicts.some((conflict) => conflict.type === "overlap")).toBe(false);
  });

  it("flags approved leave as a blocking availability conflict", async () => {
    await ctx.db.insert(employeeAvailability).values({
      employeeId: ctx.fixtures.onLeaveEmployeeId,
      startDate: "2030-02-03",
      endDate: "2030-02-07",
      type: "leave",
      status: "approved",
      reason: "Annual leave",
    });

    const conflicts = await detectConflicts(ctx.db, {
      employeeId: ctx.fixtures.onLeaveEmployeeId,
      projectId: ctx.fixtures.projectBId,
      startDate: "2030-02-04",
      endDate: "2030-02-06",
    });

    const availability = conflicts.find((conflict) => conflict.type === "availability");
    expect(availability).toBeDefined();
    expect(availability?.severity).toBe("error");
  });

  it("blocks scheduling an employee who is on leave", async () => {
    const conflicts = await detectConflicts(ctx.db, {
      employeeId: ctx.fixtures.onLeaveEmployeeId,
      projectId: ctx.fixtures.projectBId,
      startDate: "2030-02-20",
      endDate: "2030-02-21",
    });

    const inactive = conflicts.find((conflict) => conflict.type === "inactive_employee");
    expect(inactive).toBeDefined();
    expect(inactive?.severity).toBe("error");
  });

  it("warns when an allocation falls outside the project window", async () => {
    const conflicts = await detectConflicts(ctx.db, {
      employeeId: ctx.fixtures.managerEmployeeId,
      projectId: ctx.fixtures.projectAId,
      startDate: "2030-03-01",
      endDate: "2030-03-05",
      designationId: ctx.fixtures.managerDesignationId,
    });

    const outside = conflicts.find((conflict) => conflict.type === "outside_project");
    expect(outside).toBeDefined();
    expect(outside?.severity).not.toBe("error");
  });

  it("ignores the excluded assignment when checking an edit", async () => {
    const assignmentId = await insertRawAssignment(ctx.db, {
      projectId: ctx.fixtures.projectAId,
      employeeId: ctx.fixtures.managerEmployeeId,
      designationId: ctx.fixtures.managerDesignationId,
      startDate: "2030-01-08",
      endDate: "2030-01-12",
      userId: ctx.fixtures.userId,
    });

    const conflicts = await detectConflicts(ctx.db, {
      employeeId: ctx.fixtures.managerEmployeeId,
      projectId: ctx.fixtures.projectAId,
      startDate: "2030-01-08",
      endDate: "2030-01-12",
      designationId: ctx.fixtures.managerDesignationId,
      excludeAssignmentId: assignmentId,
    });

    expect(conflicts.some((conflict) => conflict.type === "overlap")).toBe(false);
  });

  it("reports a role mismatch as informational only", async () => {
    const conflicts = await detectConflicts(ctx.db, {
      employeeId: ctx.fixtures.activeEmployeeId,
      projectId: ctx.fixtures.projectBId,
      startDate: "2030-02-10",
      endDate: "2030-02-11",
      designationId: ctx.fixtures.managerDesignationId,
    });

    const mismatch = conflicts.find((conflict) => conflict.type === "role_mismatch");
    expect(mismatch).toBeDefined();
    expect(mismatch?.severity).not.toBe("error");
  });
});
