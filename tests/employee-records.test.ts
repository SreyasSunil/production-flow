import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { desc, eq } from "drizzle-orm";
import { auditLogs, employees } from "@/server/db/schema";
import {
  createAsset,
  createDocument,
  documentStatus,
  listDocuments,
  listExpiringDocuments,
  updateAsset,
} from "@/server/services/employee-records";
import { addDaysOnly, todayDateOnly } from "@/lib/dates";
import { createTestDb, type TestContext } from "./helpers/fixtures";

let ctx: TestContext;

beforeAll(async () => {
  ctx = await createTestDb();
});

afterAll(async () => {
  await ctx.close();
});

const today = todayDateOnly();

describe("document expiry status", () => {
  it("classifies expired, expiring (≤60 days), valid and no-expiry documents", () => {
    expect(documentStatus(addDaysOnly(today, -3))).toEqual({ status: "expired", daysToExpiry: -3 });
    expect(documentStatus(today)).toEqual({ status: "expiring", daysToExpiry: 0 });
    expect(documentStatus(addDaysOnly(today, 60))).toEqual({ status: "expiring", daysToExpiry: 60 });
    expect(documentStatus(addDaysOnly(today, 61))).toEqual({ status: "valid", daysToExpiry: 61 });
    expect(documentStatus(null)).toEqual({ status: "no_expiry", daysToExpiry: null });
  });
});

describe("employee documents", () => {
  it("hides the OneDrive link without employees.view_sensitive and keeps it out of the audit log", async () => {
    const { db, fixtures } = ctx;
    const hod = { ...fixtures.superAdmin, permissions: ["employees.view_sensitive"] };
    const viewer = { ...fixtures.superAdmin, permissions: [] as string[] };
    const link = "https://example.sharepoint.com/personal/crew/emirates-id-secret.pdf";

    await createDocument(db, hod, fixtures.activeEmployeeId, {
      type: "emirates_id",
      link,
      expiresOn: addDaysOnly(today, 20),
    });

    const [forHod] = await listDocuments(db, hod, fixtures.activeEmployeeId);
    expect(forHod.link).toBe(link);
    expect(forHod.linkHidden).toBe(false);
    expect(forHod.status).toBe("expiring");

    const [forViewer] = await listDocuments(db, viewer, fixtures.activeEmployeeId);
    expect(forViewer.linkHidden).toBe(true);
    expect(forViewer.link).toBeNull();

    const [audit] = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(1);
    expect(audit.action).toBe("employee.document_added");
    expect(JSON.stringify(audit)).not.toContain("emirates-id-secret");
  });

  it("lists expiring documents for active people only, soonest first", async () => {
    const { db, fixtures } = ctx;
    await createDocument(db, fixtures.superAdmin, fixtures.managerEmployeeId, {
      type: "visa",
      expiresOn: addDaysOnly(today, -5),
    });
    await createDocument(db, fixtures.superAdmin, fixtures.managerEmployeeId, {
      type: "passport",
      expiresOn: addDaysOnly(today, 400),
    });
    // A document belonging to someone inactive is not flagged.
    await createDocument(db, fixtures.superAdmin, fixtures.onLeaveEmployeeId, {
      type: "driving_licence",
      expiresOn: addDaysOnly(today, 5),
    });
    await db.update(employees).set({ status: "inactive" }).where(eq(employees.id, fixtures.onLeaveEmployeeId));

    const items = await listExpiringDocuments(db, fixtures.superAdmin);
    expect(items.map((item) => item.type)).toEqual(["visa", "emirates_id"]);
    expect(items[0].status).toBe("expired");
  });
});

describe("company assets", () => {
  it("records issue and return, auditing the return as its own action", async () => {
    const { db, fixtures } = ctx;
    const asset = await createAsset(db, fixtures.superAdmin, fixtures.activeEmployeeId, {
      name: "Radio",
      assetTag: "RAD-07",
      issuedOn: addDaysOnly(today, -10),
    });
    expect(asset.returnedOn).toBeNull();

    const returned = await updateAsset(db, fixtures.superAdmin, asset.id, { returnedOn: today });
    expect(returned.returnedOn).toBe(today);

    const [audit] = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(1);
    expect(audit.action).toBe("employee.asset_returned");

    await expect(
      updateAsset(db, fixtures.superAdmin, asset.id, { returnedOn: addDaysOnly(today, -30) }),
    ).rejects.toMatchObject({ status: 422 });
  });
});
