import { and, asc, eq, isNotNull, ne, or } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import type { AuthUser } from "@/lib/auth";
import {
  branches,
  departments,
  designations,
  employeeVisas,
  employees,
  visaTypes,
} from "@/server/db/schema";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { writeAudit } from "@/server/events";
import { addDaysOnly, daysInclusive, todayDateOnly } from "@/lib/dates";
import { assertCrewAccess, crewScopeCondition } from "@/server/scope";
import { visibleLink } from "@/server/services/employee-records";
import { visaUsageByVisa } from "@/server/services/travel";
import type { DocumentStatus, EmployeeVisaRow, ExpiringVisaRow, VisaDayUsage } from "@/lib/types";

type RequestMeta = { ip?: string | null; userAgent?: string | null };
type VisaRecord = typeof employeeVisas.$inferSelect;
type VisaTypeRecord = typeof visaTypes.$inferSelect;

const dateOrNull = (value: string | Date | null) => (value ? String(value).slice(0, 10) : null);

/**
 * A visa is due on whichever comes first: its expiry or its re-entry deadline (some residence
 * visas lapse if the holder stays abroad too long). It is "expiring" inside the type's alert window.
 */
export function visaStatus(
  expiresOn: string | null,
  reEntryExpiresOn: string | null,
  alertDays: number,
  today = todayDateOnly(),
): Pick<EmployeeVisaRow, "status" | "daysToExpiry" | "dueDate" | "dueKind"> {
  const candidates: Array<{ date: string; kind: "expiry" | "re_entry" }> = [];
  if (expiresOn) candidates.push({ date: expiresOn, kind: "expiry" });
  if (reEntryExpiresOn) candidates.push({ date: reEntryExpiresOn, kind: "re_entry" });
  if (!candidates.length) return { status: "no_expiry", daysToExpiry: null, dueDate: null, dueKind: null };
  const due = candidates.sort((a, b) => a.date.localeCompare(b.date))[0];
  let status: DocumentStatus;
  let days: number;
  if (due.date < today) {
    status = "expired";
    days = -(daysInclusive(due.date, today) - 1);
  } else {
    days = daysInclusive(today, due.date) - 1;
    status = days <= alertDays ? "expiring" : "valid";
  }
  return { status, daysToExpiry: days, dueDate: due.date, dueKind: due.kind };
}

function toVisaRow(
  record: VisaRecord,
  type: VisaTypeRecord,
  user: Pick<AuthUser, "permissions">,
  usage: VisaDayUsage | null = null,
): EmployeeVisaRow {
  const expiresOn = dateOrNull(record.expiresOn);
  const reEntryExpiresOn = dateOrNull(record.reEntryExpiresOn);
  return {
    id: record.id,
    employeeId: record.employeeId,
    visaTypeId: type.id,
    visaTypeName: type.name,
    country: type.country,
    entries: type.entries,
    maxStayDays: type.maxStayDays,
    alertDays: type.alertDays,
    issuedOn: dateOrNull(record.issuedOn),
    expiresOn,
    reEntryExpiresOn,
    ...visibleLink(record.link, user),
    notes: record.notes,
    ...visaStatus(expiresOn, reEntryExpiresOn, type.alertDays),
    allowedDays: type.allowedDays,
    usage: type.allowedDays !== null ? usage : null,
  };
}

async function loadType(db: AppDatabase, id: string) {
  const [type] = await db.select().from(visaTypes).where(eq(visaTypes.id, id)).limit(1);
  if (!type) throw new ValidationError("Choose a visa type.", [{ path: "visaTypeId", message: "Choose a visa type." }]);
  return type;
}

async function crewLabel(db: AppDatabase, employeeId: string) {
  const [row] = await db
    .select({ code: employees.employeeCode, firstName: employees.firstName, lastName: employees.lastName })
    .from(employees)
    .where(eq(employees.id, employeeId))
    .limit(1);
  return row ? `${row.code} — ${row.firstName} ${row.lastName}` : "a crew member";
}

/** When only the issue date is given, the type's validity fills in the expiry (issue day counts as day 1). */
function suggestedExpiry(issuedOn: string | null, expiresOn: string | null, type: VisaTypeRecord) {
  if (expiresOn || !issuedOn || !type.validityDays) return expiresOn;
  return addDaysOnly(issuedOn, type.validityDays - 1);
}

function assertDates(issuedOn: string | null, expiresOn: string | null) {
  if (issuedOn && expiresOn && issuedOn > expiresOn) {
    throw new ValidationError("Expiry must be on or after the issue date.", [
      { path: "expiresOn", message: "Expiry must be on or after the issue date." },
    ]);
  }
}

const auditView = (row: VisaRecord, typeName: string) => ({
  visaType: typeName,
  issuedOn: dateOrNull(row.issuedOn),
  expiresOn: dateOrNull(row.expiresOn),
  reEntryExpiresOn: dateOrNull(row.reEntryExpiresOn),
});

export async function listVisas(db: AppDatabase, user: AuthUser, employeeId: string): Promise<EmployeeVisaRow[]> {
  await assertCrewAccess(db, user, employeeId);
  const rows = await db
    .select({ visa: employeeVisas, type: visaTypes })
    .from(employeeVisas)
    .innerJoin(visaTypes, eq(visaTypes.id, employeeVisas.visaTypeId))
    .where(eq(employeeVisas.employeeId, employeeId))
    .orderBy(asc(employeeVisas.expiresOn), asc(visaTypes.name));
  const usage = await visaUsageByVisa(db, [employeeId]);
  return rows.map((row) => toVisaRow(row.visa, row.type, user, usage.get(row.visa.id) ?? null));
}

type VisaInput = {
  visaTypeId?: string;
  issuedOn?: string | null;
  expiresOn?: string | null;
  reEntryExpiresOn?: string | null;
  link?: string | null;
  notes?: string | null;
};

export async function createVisa(
  db: AppDatabase,
  user: AuthUser,
  employeeId: string,
  input: VisaInput & { visaTypeId: string },
  meta: RequestMeta = {},
) {
  await assertCrewAccess(db, user, employeeId);
  const type = await loadType(db, input.visaTypeId);
  const issuedOn = input.issuedOn ?? null;
  const expiresOn = suggestedExpiry(issuedOn, input.expiresOn ?? null, type);
  assertDates(issuedOn, expiresOn);
  const [row] = await db
    .insert(employeeVisas)
    .values({
      employeeId,
      visaTypeId: type.id,
      issuedOn,
      expiresOn,
      reEntryExpiresOn: input.reEntryExpiresOn ?? null,
      link: input.link ?? null,
      notes: input.notes ?? null,
      createdById: user.id,
    })
    .returning();
  await writeAudit(db, {
    actorId: user.id,
    action: "employee.visa_added",
    entityType: "employee",
    entityId: employeeId,
    summary: `Added ${type.name} visa for ${await crewLabel(db, employeeId)}.`,
    after: auditView(row, type.name),
    ...meta,
  });
  return toVisaRow(row, type, user);
}

export async function updateVisa(db: AppDatabase, user: AuthUser, id: string, patch: VisaInput, meta: RequestMeta = {}) {
  const [current] = await db.select().from(employeeVisas).where(eq(employeeVisas.id, id)).limit(1);
  if (!current) throw new NotFoundError("Visa not found.");
  await assertCrewAccess(db, user, current.employeeId);
  const type = await loadType(db, patch.visaTypeId ?? current.visaTypeId);
  const issuedOn = patch.issuedOn !== undefined ? patch.issuedOn : dateOrNull(current.issuedOn);
  const expiresOn = patch.expiresOn !== undefined ? patch.expiresOn : dateOrNull(current.expiresOn);
  assertDates(issuedOn, expiresOn);
  const [row] = await db
    .update(employeeVisas)
    .set({
      visaTypeId: type.id,
      issuedOn,
      expiresOn,
      reEntryExpiresOn:
        patch.reEntryExpiresOn !== undefined ? patch.reEntryExpiresOn : dateOrNull(current.reEntryExpiresOn),
      link: patch.link !== undefined ? patch.link : current.link,
      notes: patch.notes !== undefined ? patch.notes : current.notes,
      updatedAt: new Date(),
    })
    .where(eq(employeeVisas.id, id))
    .returning();
  const [previousType] = await db.select({ name: visaTypes.name }).from(visaTypes).where(eq(visaTypes.id, current.visaTypeId));
  await writeAudit(db, {
    actorId: user.id,
    action: "employee.visa_updated",
    entityType: "employee",
    entityId: current.employeeId,
    summary: `Updated ${type.name} visa for ${await crewLabel(db, current.employeeId)}.`,
    before: auditView(current, previousType?.name ?? type.name),
    after: auditView(row, type.name),
    ...meta,
  });
  return toVisaRow(row, type, user);
}

export async function deleteVisa(db: AppDatabase, user: AuthUser, id: string, meta: RequestMeta = {}) {
  const [current] = await db
    .select({ visa: employeeVisas, typeName: visaTypes.name })
    .from(employeeVisas)
    .innerJoin(visaTypes, eq(visaTypes.id, employeeVisas.visaTypeId))
    .where(eq(employeeVisas.id, id))
    .limit(1);
  if (!current) throw new NotFoundError("Visa not found.");
  await assertCrewAccess(db, user, current.visa.employeeId);
  await db.delete(employeeVisas).where(eq(employeeVisas.id, id));
  await writeAudit(db, {
    actorId: user.id,
    action: "employee.visa_removed",
    entityType: "employee",
    entityId: current.visa.employeeId,
    summary: `Removed ${current.typeName} visa for ${await crewLabel(db, current.visa.employeeId)}.`,
    before: auditView(current.visa, current.typeName),
    ...meta,
  });
  return { ok: true };
}

/**
 * Visas of active crew that have expired or fall inside their own type's alert window.
 * Each type sets its own warning period, so the filter runs after the status is worked out.
 */
export async function listExpiringVisas(db: AppDatabase, user: AuthUser): Promise<ExpiringVisaRow[]> {
  const rows = await db
    .select({
      visa: employeeVisas,
      type: visaTypes,
      firstName: employees.firstName,
      lastName: employees.lastName,
      color: employees.avatarColor,
      designationName: designations.name,
      departmentName: departments.name,
      branchName: branches.name,
    })
    .from(employeeVisas)
    .innerJoin(visaTypes, eq(visaTypes.id, employeeVisas.visaTypeId))
    .innerJoin(employees, eq(employees.id, employeeVisas.employeeId))
    .innerJoin(designations, eq(designations.id, employees.designationId))
    .innerJoin(departments, eq(departments.id, employees.departmentId))
    .leftJoin(branches, eq(branches.id, employees.branchId))
    .where(
      and(
        ne(employees.status, "inactive"),
        or(isNotNull(employeeVisas.expiresOn), isNotNull(employeeVisas.reEntryExpiresOn)),
        crewScopeCondition(user),
      ),
    );
  return rows
    .map((row) => ({
      ...toVisaRow(row.visa, row.type, user),
      employeeName: `${row.firstName} ${row.lastName}`,
      employeeColor: row.color,
      designationName: row.designationName,
      departmentName: row.departmentName,
      branchName: row.branchName,
    }))
    .filter((row) => row.status === "expired" || row.status === "expiring")
    .sort((a, b) => (a.dueDate ?? "").localeCompare(b.dueDate ?? ""));
}
