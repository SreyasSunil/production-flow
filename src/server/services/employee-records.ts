import { and, asc, eq, isNotNull, lte, ne } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import type { AuthUser } from "@/lib/auth";
import { designations, employeeAssets, employeeDocuments, employees } from "@/server/db/schema";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { assertCrewAccess, crewScopeCondition } from "@/server/scope";
import { writeAudit } from "@/server/events";
import { addDaysOnly, daysInclusive, todayDateOnly } from "@/lib/dates";
import { DOCUMENT_EXPIRY_WARNING_DAYS, DOCUMENT_TYPE_LABELS } from "@/lib/constants";
import type {
  DocumentStatus,
  EmployeeAssetRow,
  EmployeeDocumentRow,
  ExpiringDocumentRow,
} from "@/lib/types";

type RequestMeta = { ip?: string | null; userAgent?: string | null };
type DocumentRecord = typeof employeeDocuments.$inferSelect;
type AssetRecord = typeof employeeAssets.$inferSelect;

const dateOrNull = (value: string | Date | null) => (value ? String(value).slice(0, 10) : null);

/* ------------------------------------------------------------------ */
/* Documents                                                           */
/* ------------------------------------------------------------------ */

export function documentStatus(expiresOn: string | null, today = todayDateOnly()): {
  status: DocumentStatus;
  daysToExpiry: number | null;
} {
  if (!expiresOn) return { status: "no_expiry", daysToExpiry: null };
  if (expiresOn < today) return { status: "expired", daysToExpiry: -(daysInclusive(expiresOn, today) - 1) };
  const days = daysInclusive(today, expiresOn) - 1;
  return { status: days <= DOCUMENT_EXPIRY_WARNING_DAYS ? "expiring" : "valid", daysToExpiry: days };
}

/**
 * Links point at passport and visa scans, so they are only returned to viewers with
 * `employees.view_sensitive`. Everyone else still sees the dates and status.
 */
export function visibleLink(link: string | null, user: Pick<AuthUser, "permissions">) {
  if (!link) return { link: null, linkHidden: false };
  if (user.permissions.includes("employees.view_sensitive")) return { link, linkHidden: false };
  return { link: null, linkHidden: true };
}

function toDocumentRow(record: DocumentRecord, user: AuthUser): EmployeeDocumentRow {
  const expiresOn = dateOrNull(record.expiresOn);
  return {
    id: record.id,
    employeeId: record.employeeId,
    type: record.type,
    title: record.title,
    ...visibleLink(record.link, user),
    issuedOn: dateOrNull(record.issuedOn),
    expiresOn,
    notes: record.notes,
    ...documentStatus(expiresOn),
  };
}

export async function listDocuments(db: AppDatabase, user: AuthUser, employeeId: string) {
  await assertCrewAccess(db, user, employeeId);
  const rows = await db
    .select()
    .from(employeeDocuments)
    .where(eq(employeeDocuments.employeeId, employeeId))
    .orderBy(asc(employeeDocuments.expiresOn), asc(employeeDocuments.createdAt));
  return rows.map((row) => toDocumentRow(row, user));
}

async function employeeLabel(db: AppDatabase, employeeId: string) {
  const [row] = await db
    .select({ code: employees.employeeCode, firstName: employees.firstName, lastName: employees.lastName })
    .from(employees)
    .where(eq(employees.id, employeeId))
    .limit(1);
  if (!row) throw new NotFoundError("Crew member not found.");
  return `${row.code} — ${row.firstName} ${row.lastName}`;
}

const documentLabel = (type: string, title: string | null) => title || DOCUMENT_TYPE_LABELS[type] || type;

type DocumentInput = {
  type?: string;
  title?: string | null;
  link?: string | null;
  issuedOn?: string | null;
  expiresOn?: string | null;
  notes?: string | null;
};

export async function createDocument(
  db: AppDatabase,
  user: AuthUser,
  employeeId: string,
  input: DocumentInput & { type: string },
  meta: RequestMeta = {},
) {
  await assertCrewAccess(db, user, employeeId);
  const who = await employeeLabel(db, employeeId);
  const [row] = await db
    .insert(employeeDocuments)
    .values({
      employeeId,
      type: input.type as DocumentRecord["type"],
      title: input.title ?? null,
      link: input.link ?? null,
      issuedOn: input.issuedOn ?? null,
      expiresOn: input.expiresOn ?? null,
      notes: input.notes ?? null,
      createdById: user.id,
    })
    .returning();
  await writeAudit(db, {
    actorId: user.id,
    action: "employee.document_added",
    entityType: "employee",
    entityId: employeeId,
    // Links are left out of the audit trail: it is permanent and readable by more people.
    summary: `Added ${documentLabel(row.type, row.title)} for ${who}.`,
    after: { type: row.type, title: row.title, issuedOn: row.issuedOn, expiresOn: row.expiresOn },
    ...meta,
  });
  return toDocumentRow(row, user);
}

export async function updateDocument(
  db: AppDatabase,
  user: AuthUser,
  id: string,
  patch: DocumentInput,
  meta: RequestMeta = {},
) {
  const [current] = await db.select().from(employeeDocuments).where(eq(employeeDocuments.id, id)).limit(1);
  if (!current) throw new NotFoundError("Document not found.");
  await assertCrewAccess(db, user, current.employeeId);
  const issuedOn = patch.issuedOn !== undefined ? patch.issuedOn : dateOrNull(current.issuedOn);
  const expiresOn = patch.expiresOn !== undefined ? patch.expiresOn : dateOrNull(current.expiresOn);
  if (issuedOn && expiresOn && issuedOn > expiresOn) {
    throw new ValidationError("Expiry must be on or after the issue date.", [
      { path: "expiresOn", message: "Expiry must be on or after the issue date." },
    ]);
  }
  const [row] = await db
    .update(employeeDocuments)
    .set({
      type: (patch.type as DocumentRecord["type"]) ?? current.type,
      title: patch.title !== undefined ? patch.title : current.title,
      link: patch.link !== undefined ? patch.link : current.link,
      issuedOn,
      expiresOn,
      notes: patch.notes !== undefined ? patch.notes : current.notes,
      updatedAt: new Date(),
    })
    .where(eq(employeeDocuments.id, id))
    .returning();
  await writeAudit(db, {
    actorId: user.id,
    action: "employee.document_updated",
    entityType: "employee",
    entityId: current.employeeId,
    summary: `Updated ${documentLabel(row.type, row.title)} for ${await employeeLabel(db, current.employeeId)}.`,
    before: { type: current.type, title: current.title, issuedOn: current.issuedOn, expiresOn: current.expiresOn },
    after: { type: row.type, title: row.title, issuedOn: row.issuedOn, expiresOn: row.expiresOn },
    ...meta,
  });
  return toDocumentRow(row, user);
}

export async function deleteDocument(db: AppDatabase, user: AuthUser, id: string, meta: RequestMeta = {}) {
  const [current] = await db.select().from(employeeDocuments).where(eq(employeeDocuments.id, id)).limit(1);
  if (!current) throw new NotFoundError("Document not found.");
  await assertCrewAccess(db, user, current.employeeId);
  const who = await employeeLabel(db, current.employeeId);
  await db.delete(employeeDocuments).where(eq(employeeDocuments.id, id));
  await writeAudit(db, {
    actorId: user.id,
    action: "employee.document_removed",
    entityType: "employee",
    entityId: current.employeeId,
    summary: `Removed ${documentLabel(current.type, current.title)} for ${who}.`,
    before: { type: current.type, title: current.title, expiresOn: current.expiresOn },
    ...meta,
  });
  return { ok: true };
}

/** Documents of active crew members that have expired or expire within `days`. */
export async function listExpiringDocuments(
  db: AppDatabase,
  user: AuthUser,
  days = DOCUMENT_EXPIRY_WARNING_DAYS,
): Promise<ExpiringDocumentRow[]> {
  const rows = await db
    .select({
      document: employeeDocuments,
      firstName: employees.firstName,
      lastName: employees.lastName,
      color: employees.avatarColor,
      designationName: designations.name,
    })
    .from(employeeDocuments)
    .innerJoin(employees, eq(employees.id, employeeDocuments.employeeId))
    .innerJoin(designations, eq(designations.id, employees.designationId))
    .where(
      and(
        isNotNull(employeeDocuments.expiresOn),
        lte(employeeDocuments.expiresOn, addDaysOnly(todayDateOnly(), days)),
        ne(employees.status, "inactive"),
        crewScopeCondition(user),
      ),
    )
    .orderBy(asc(employeeDocuments.expiresOn));
  return rows.map((row) => ({
    ...toDocumentRow(row.document, user),
    employeeName: `${row.firstName} ${row.lastName}`,
    employeeColor: row.color,
    designationName: row.designationName,
  }));
}

/* ------------------------------------------------------------------ */
/* Company assets                                                      */
/* ------------------------------------------------------------------ */

function toAssetRow(record: AssetRecord): EmployeeAssetRow {
  return {
    id: record.id,
    employeeId: record.employeeId,
    name: record.name,
    assetTag: record.assetTag,
    issuedOn: dateOrNull(record.issuedOn),
    returnedOn: dateOrNull(record.returnedOn),
    condition: record.condition,
    notes: record.notes,
  };
}

export async function listAssets(db: AppDatabase, employeeId: string, user?: Pick<AuthUser, "crewScope">) {
  if (user) await assertCrewAccess(db, user, employeeId);
  const rows = await db
    .select()
    .from(employeeAssets)
    .where(eq(employeeAssets.employeeId, employeeId))
    .orderBy(asc(employeeAssets.returnedOn), asc(employeeAssets.issuedOn));
  return rows.map(toAssetRow);
}

type AssetInput = {
  name?: string;
  assetTag?: string | null;
  issuedOn?: string | null;
  returnedOn?: string | null;
  condition?: string | null;
  notes?: string | null;
};

export async function createAsset(
  db: AppDatabase,
  user: AuthUser,
  employeeId: string,
  input: AssetInput & { name: string },
  meta: RequestMeta = {},
) {
  await assertCrewAccess(db, user, employeeId);
  const who = await employeeLabel(db, employeeId);
  const [row] = await db
    .insert(employeeAssets)
    .values({
      employeeId,
      name: input.name,
      assetTag: input.assetTag ?? null,
      issuedOn: input.issuedOn ?? null,
      returnedOn: input.returnedOn ?? null,
      condition: input.condition ?? null,
      notes: input.notes ?? null,
      createdById: user.id,
    })
    .returning();
  await writeAudit(db, {
    actorId: user.id,
    action: "employee.asset_issued",
    entityType: "employee",
    entityId: employeeId,
    summary: `Issued ${row.name}${row.assetTag ? ` (${row.assetTag})` : ""} to ${who}.`,
    after: toAssetRow(row),
    ...meta,
  });
  return toAssetRow(row);
}

export async function updateAsset(
  db: AppDatabase,
  user: AuthUser,
  id: string,
  patch: AssetInput,
  meta: RequestMeta = {},
) {
  const [current] = await db.select().from(employeeAssets).where(eq(employeeAssets.id, id)).limit(1);
  if (!current) throw new NotFoundError("Asset not found.");
  await assertCrewAccess(db, user, current.employeeId);
  const issuedOn = patch.issuedOn !== undefined ? patch.issuedOn : dateOrNull(current.issuedOn);
  const returnedOn = patch.returnedOn !== undefined ? patch.returnedOn : dateOrNull(current.returnedOn);
  if (issuedOn && returnedOn && issuedOn > returnedOn) {
    throw new ValidationError("Return date must be on or after the issue date.", [
      { path: "returnedOn", message: "Return date must be on or after the issue date." },
    ]);
  }
  const [row] = await db
    .update(employeeAssets)
    .set({
      name: patch.name ?? current.name,
      assetTag: patch.assetTag !== undefined ? patch.assetTag : current.assetTag,
      issuedOn,
      returnedOn,
      condition: patch.condition !== undefined ? patch.condition : current.condition,
      notes: patch.notes !== undefined ? patch.notes : current.notes,
      updatedAt: new Date(),
    })
    .where(eq(employeeAssets.id, id))
    .returning();
  const returned = !current.returnedOn && row.returnedOn;
  await writeAudit(db, {
    actorId: user.id,
    action: returned ? "employee.asset_returned" : "employee.asset_updated",
    entityType: "employee",
    entityId: current.employeeId,
    summary: `${returned ? "Returned" : "Updated"} ${row.name}${row.assetTag ? ` (${row.assetTag})` : ""} — ${await employeeLabel(db, current.employeeId)}.`,
    before: toAssetRow(current),
    after: toAssetRow(row),
    ...meta,
  });
  return toAssetRow(row);
}

export async function deleteAsset(db: AppDatabase, user: AuthUser, id: string, meta: RequestMeta = {}) {
  const [current] = await db.select().from(employeeAssets).where(eq(employeeAssets.id, id)).limit(1);
  if (!current) throw new NotFoundError("Asset not found.");
  await assertCrewAccess(db, user, current.employeeId);
  const who = await employeeLabel(db, current.employeeId);
  await db.delete(employeeAssets).where(eq(employeeAssets.id, id));
  await writeAudit(db, {
    actorId: user.id,
    action: "employee.asset_removed",
    entityType: "employee",
    entityId: current.employeeId,
    summary: `Removed asset record ${current.name} for ${who}.`,
    before: toAssetRow(current),
    ...meta,
  });
  return { ok: true };
}
