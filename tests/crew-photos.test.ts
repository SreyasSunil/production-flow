import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { auditLogs } from "@/server/db/schema";
import { getEmployeeDetail, getEmployeePhoto, listEmployees, setEmployeePhoto, updateEmployee } from "@/server/services/employees";
import { getBoard } from "@/server/services/board";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { GO_TO, SHORTCUT_GROUPS, isTypingTarget } from "@/lib/shortcuts";
import { createTestDb, makeUser, type TestContext } from "./helpers/fixtures";

/*
 * Crew photos are stored small and served from their own address, so lists and the status board
 * only carry a versioned link. They must respect crew scope and never land in the audit log.
 */

// A 1×1 JPEG is plenty to stand in for a real photo.
const TINY_JPEG =
  "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACv/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AN//Z";

let ctx: TestContext;

beforeAll(async () => {
  ctx = await createTestDb();
});

afterAll(async () => {
  await ctx.close();
});

describe("crew photos", () => {
  it("has no photo address until one is added", async () => {
    const { db, fixtures } = ctx;
    const detail = await getEmployeeDetail(db, fixtures.superAdmin, fixtures.activeEmployeeId);
    expect(detail.photoUrl).toBeNull();
    await expect(getEmployeePhoto(db, fixtures.superAdmin, fixtures.activeEmployeeId)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("stores a photo and hands out a versioned address everywhere the person is listed", async () => {
    const { db, fixtures } = ctx;
    const { photoUrl } = await setEmployeePhoto(db, fixtures.superAdmin, fixtures.activeEmployeeId, TINY_JPEG);
    expect(photoUrl).toMatch(new RegExp(`^/api/employees/${fixtures.activeEmployeeId}/photo\\?v=\\d+$`));

    const photo = await getEmployeePhoto(db, fixtures.superAdmin, fixtures.activeEmployeeId);
    expect(photo.contentType).toBe("image/jpeg");
    expect(photo.bytes.length).toBeGreaterThan(50);

    const detail = await getEmployeeDetail(db, fixtures.superAdmin, fixtures.activeEmployeeId);
    expect(detail.photoUrl).toBe(photoUrl);
    const list = await listEmployees(db, fixtures.superAdmin, { page: 1, pageSize: 50 } as never);
    expect(list.items.find((item) => item.id === fixtures.activeEmployeeId)?.photoUrl).toBe(photoUrl);

    const board = await getBoard(db, fixtures.superAdmin, { from: "2030-01-01", to: "2030-01-07", page: 1, pageSize: 50 } as never);
    const person = board.people.find((item) => item.id === fixtures.activeEmployeeId);
    expect(person?.photoUrl).toBe(photoUrl);
    // Only the link travels with the board, never the picture itself.
    expect(JSON.stringify(board)).not.toContain("base64");
  });

  it("refuses anything that isn't a small JPG, PNG or WebP picture", async () => {
    const { db, fixtures } = ctx;
    await expect(
      setEmployeePhoto(db, fixtures.superAdmin, fixtures.activeEmployeeId, "data:text/html;base64,PHNjcmlwdD4="),
    ).rejects.toBeInstanceOf(ValidationError);
    await expect(
      setEmployeePhoto(db, fixtures.superAdmin, fixtures.activeEmployeeId, `data:image/jpeg;base64,${"A".repeat(400_001)}`),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("keeps photos inside the login's crew scope", async () => {
    const { db, fixtures } = ctx;
    const elsewhere = makeUser({ crewScope: { departmentIds: ["00000000-0000-4000-8000-000000000000"], branchIds: null } });
    await expect(getEmployeePhoto(db, elsewhere, fixtures.activeEmployeeId)).rejects.toBeInstanceOf(NotFoundError);
    await expect(setEmployeePhoto(db, elsewhere, fixtures.activeEmployeeId, TINY_JPEG)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("never writes the picture into the activity log", async () => {
    const { db, fixtures } = ctx;
    await updateEmployee(db, fixtures.superAdmin, fixtures.activeEmployeeId, { notes: "Photo test" });
    const rows = await db
      .select({ before: auditLogs.before, after: auditLogs.after, action: auditLogs.action })
      .from(auditLogs)
      .where(and(eq(auditLogs.entityType, "employee"), eq(auditLogs.entityId, fixtures.activeEmployeeId)));
    expect(rows.some((row) => row.action === "employee.photo_set")).toBe(true);
    expect(JSON.stringify(rows)).not.toContain("base64");
  });

  it("removes a photo, so initials show again", async () => {
    const { db, fixtures } = ctx;
    const result = await setEmployeePhoto(db, fixtures.superAdmin, fixtures.activeEmployeeId, null);
    expect(result.photoUrl).toBeNull();
    await expect(getEmployeePhoto(db, fixtures.superAdmin, fixtures.activeEmployeeId)).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("keyboard shortcuts list", () => {
  it("gives every page jump its own letter", () => {
    const keys = GO_TO.map((item) => item.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("documents the status board keys in the help list", () => {
    const board = SHORTCUT_GROUPS.find((group) => group.title === "Status board");
    const keys = board?.shortcuts.flatMap((shortcut) => shortcut.keys) ?? [];
    for (const key of [",", ".", "t", "l", "f", "z", "Del", "1 – 9"]) expect(keys).toContain(key);
  });

  it("stays quiet while someone types in a box", () => {
    expect(isTypingTarget({ tagName: "INPUT", isContentEditable: false } as unknown as EventTarget)).toBe(true);
    expect(isTypingTarget({ tagName: "TEXTAREA", isContentEditable: false } as unknown as EventTarget)).toBe(true);
    expect(isTypingTarget({ tagName: "DIV", isContentEditable: true } as unknown as EventTarget)).toBe(true);
    expect(isTypingTarget({ tagName: "BUTTON", isContentEditable: false } as unknown as EventTarget)).toBe(false);
  });
});
