import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asc, eq } from "drizzle-orm";
import {
  createAssignment,
  updateAssignment,
} from "@/server/services/assignments";
import { auditLogs, assignmentChangeEvents } from "@/server/db/schema";
import { ConflictError, ForbiddenError } from "@/lib/errors";
import { createTestDb, type TestContext } from "./helpers/fixtures";

let ctx: TestContext;

beforeAll(async () => {
  ctx = await createTestDb();
});

afterAll(async () => {
  await ctx.close();
});

/**
 * Drizzle wraps driver errors, so the trigger message ("… is immutable") lives
 * on `cause`. Walk the chain and assert the whole message.
 */
function errorChainMessage(error: unknown): string {
  const parts: string[] = [];
  let current: unknown = error;
  for (let depth = 0; current && depth < 8; depth += 1) {
    const next =
      typeof current === "object" && current !== null && "cause" in current
        ? (current as { cause?: unknown }).cause
        : undefined;
    parts.push(current instanceof Error ? current.message : String(current));
    current = next;
  }
  return parts.join(" | ");
}

async function expectImmutableRejection(run: () => Promise<unknown>) {
  let caught: unknown;
  try {
    await run();
  } catch (error) {
    caught = error;
  }
  expect(caught, "expected the query to be rejected as immutable").toBeDefined();
  expect(errorChainMessage(caught)).toMatch(/immutable/i);
}

async function eventsFor(assignmentId: string) {
  return ctx.db
    .select()
    .from(assignmentChangeEvents)
    .where(eq(assignmentChangeEvents.assignmentId, assignmentId))
    .orderBy(asc(assignmentChangeEvents.changedAt));
}

describe("assignment history & override policy", () => {
  it("appends an immutable event for every assignment mutation", async () => {
    const created = await createAssignment(
      ctx.db,
      ctx.fixtures.superAdmin,
      {
        projectId: ctx.fixtures.projectAId,
        employeeId: ctx.fixtures.activeEmployeeId,
        designationId: ctx.fixtures.designationId,
        startDate: "2030-01-03",
        endDate: "2030-01-05",
        reason: "Initial booking",
      },
    );

    await updateAssignment(ctx.db, ctx.fixtures.superAdmin, created.id, {
      endDate: "2030-01-06",
      reason: "Client added a rehearsal day",
    });
    await updateAssignment(ctx.db, ctx.fixtures.superAdmin, created.id, {
      startDate: "2030-01-04",
      reason: "Travel day trimmed",
    });

    const events = await eventsFor(created.id);
    expect(events).toHaveLength(3);
    expect(events[0].changeType).toBe("created");
    expect(events[1].changeType).toBe("extended");
    expect(events[2].changeType).toBe("shortened");

    // The earliest record still holds the original values — nothing overwrote it.
    expect(String(events[0].newStartDate)).toBe("2030-01-03");
    expect(String(events[0].newEndDate)).toBe("2030-01-05");
    expect(String(events[1].previousEndDate)).toBe("2030-01-05");
    expect(String(events[1].newEndDate)).toBe("2030-01-06");
    expect(String(events[2].previousStartDate)).toBe("2030-01-03");
    expect(String(events[2].newStartDate)).toBe("2030-01-04");

    // Every change also writes an audit entry.
    const audits = await ctx.db
      .select({ id: auditLogs.id })
      .from(auditLogs)
      .where(eq(auditLogs.entityId, created.id));
    expect(audits.length).toBeGreaterThanOrEqual(3);
  });

  it("blocks a conflicting allocation unless an authorised override is supplied", async () => {
    // activeEmployee already owns 2030-01-03 → 2030-01-04 on project A.
    const input = {
      projectId: ctx.fixtures.projectAId,
      employeeId: ctx.fixtures.activeEmployeeId,
      designationId: ctx.fixtures.designationId,
      startDate: "2030-01-03",
      endDate: "2030-01-04",
    };

    await expect(createAssignment(ctx.db, ctx.fixtures.superAdmin, input)).rejects.toBeInstanceOf(ConflictError);

    await expect(
      createAssignment(ctx.db, ctx.fixtures.superAdmin, {
        ...input,
        overrideConflicts: true,
        overrideReason: "Intentional double-booking for a live broadcast.",
      }),
    ).resolves.toBeTruthy();

    const events = await ctx.db
      .select()
      .from(assignmentChangeEvents)
      .where(eq(assignmentChangeEvents.overrideConflicts, true));
    expect(events.length).toBeGreaterThanOrEqual(1);
    expect(events[0].overrideConflicts).toBe(true);
  });

  it("rejects an override when the actor lacks the permission", async () => {
    const limited = { ...ctx.fixtures.superAdmin, permissions: [] };
    await expect(
      createAssignment(ctx.db, limited, {
        projectId: ctx.fixtures.projectAId,
        employeeId: ctx.fixtures.activeEmployeeId,
        designationId: ctx.fixtures.designationId,
        startDate: "2030-01-03",
        endDate: "2030-01-04",
        overrideConflicts: true,
        overrideReason: "Trying without permission to double-book.",
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("prevents updates and deletes on history rows at the database level", async () => {
    const [event] = await ctx.db
      .select({ id: assignmentChangeEvents.id })
      .from(assignmentChangeEvents)
      .limit(1);

    await expectImmutableRejection(() =>
      ctx.db
        .update(assignmentChangeEvents)
        .set({ reason: "tampered" })
        .where(eq(assignmentChangeEvents.id, event.id)),
    );

    await expectImmutableRejection(() =>
      ctx.db.delete(assignmentChangeEvents).where(eq(assignmentChangeEvents.id, event.id)),
    );
  });

  it("prevents updates and deletes on audit log rows at the database level", async () => {
    const [entry] = await ctx.db.select({ id: auditLogs.id }).from(auditLogs).limit(1);
    expect(entry).toBeDefined();

    await expectImmutableRejection(() =>
      ctx.db.update(auditLogs).set({ summary: "tampered" }).where(eq(auditLogs.id, entry.id)),
    );

    await expectImmutableRejection(() =>
      ctx.db.delete(auditLogs).where(eq(auditLogs.id, entry.id)),
    );
  });
});
