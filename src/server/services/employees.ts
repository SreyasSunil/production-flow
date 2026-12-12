import { and, asc, count, desc, eq, gte, ilike, inArray, lte, ne, or, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import {
  branches,
  crewLevels,
  departments,
  designations,
  employeeAvailability,
  employeeSkills,
  employees,
  projectAssignments,
  projects,
  skills,
} from "@/server/db/schema";
import type { AuthUser } from "@/lib/auth";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { writeAudit } from "@/server/events";
import { selectAssignments } from "@/server/repository";
import { listHistory } from "@/server/services/history";
import { listAssets, listDocuments } from "@/server/services/employee-records";
import { listVisas } from "@/server/services/visas";
import { assertCrewAccess, assertScopeAllows, crewScopeCondition } from "@/server/scope";
import { syncTripsForEmployee } from "@/server/services/travel";
import { todayDateOnly, daysInclusive, addDaysOnly } from "@/lib/dates";
import type { AvailabilityRow, CrewType, EmployeeDetail, EmployeeSummary, Paginated } from "@/lib/types";

type RequestMeta = { ip?: string | null; userAgent?: string | null };

function employeeColumns() {
  return {
    id: employees.id,
    employeeCode: employees.employeeCode,
    firstName: employees.firstName,
    lastName: employees.lastName,
    email: employees.email,
    phone: employees.phone,
    designationId: designations.id,
    designationName: designations.name,
    designationColor: designations.color,
    designationCategory: designations.category,
    departmentId: departments.id,
    departmentName: departments.name,
    departmentColor: departments.color,
    branchId: employees.branchId,
    branchName: branches.name,
    branchCode: branches.code,
    crewType: employees.crewType,
    levelId: crewLevels.id,
    levelName: crewLevels.name,
    levelRank: crewLevels.rank,
    status: employees.status,
    employmentType: employees.employmentType,
    weeklyCapacityHours: employees.weeklyCapacityHours,
    location: employees.location,
    timezone: employees.timezone,
    hireDate: employees.hireDate,
    avatarColor: employees.avatarColor,
    photoUpdatedAt: employees.photoUpdatedAt,
    notes: employees.notes,
    nationality: employees.nationality,
    dateOfBirth: employees.dateOfBirth,
    emergencyContactName: employees.emergencyContactName,
    emergencyContactPhone: employees.emergencyContactPhone,
  };
}

type EmployeeBase = {
  id: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  designationId: string;
  designationName: string;
  designationColor: string;
  designationCategory: string;
  departmentId: string;
  departmentName: string;
  departmentColor: string;
  branchId: string | null;
  branchName: string | null;
  branchCode: string | null;
  crewType: CrewType;
  levelId: string | null;
  levelName: string | null;
  levelRank: number | null;
  status: "active" | "on_leave" | "inactive";
  employmentType: string;
  weeklyCapacityHours: number;
  location: string | null;
  timezone: string;
  hireDate: string | null;
  avatarColor: string;
  photoUpdatedAt: Date | null;
  notes: string | null;
  nationality: string | null;
  dateOfBirth: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
};

async function enrich(db: AppDatabase, rows: EmployeeBase[]): Promise<EmployeeSummary[]> {
  if (!rows.length) return [];
  const ids = rows.map((row) => row.id);
  const today = todayDateOnly();
  const windowEnd = addDaysOnly(today, 30);

  const [skillRows, assignmentRows] = await Promise.all([
    db
      .select({ employeeId: employeeSkills.employeeId, name: skills.name })
      .from(employeeSkills)
      .innerJoin(skills, eq(skills.id, employeeSkills.skillId))
      .where(inArray(employeeSkills.employeeId, ids)),
    db
      .select({
        employeeId: projectAssignments.employeeId,
        startDate: projectAssignments.startDate,
        endDate: projectAssignments.endDate,
        status: projectAssignments.status,
      })
      .from(projectAssignments)
      .where(
        and(
          inArray(projectAssignments.employeeId, ids),
          ne(projectAssignments.status, "cancelled"),
          lte(projectAssignments.startDate, windowEnd),
          gte(projectAssignments.endDate, today),
        ),
      ),
  ]);

  const skillsMap = new Map<string, string[]>();
  for (const row of skillRows) {
    const list = skillsMap.get(row.employeeId) ?? [];
    list.push(row.name);
    skillsMap.set(row.employeeId, list);
  }

  return rows.map((row) => {
    const assignments = assignmentRows.filter((item) => item.employeeId === row.id);
    const active = assignments.filter(
      (item) =>
        String(item.startDate).slice(0, 10) <= today &&
        String(item.endDate).slice(0, 10) >= today &&
        ["planned", "confirmed", "active"].includes(item.status),
    ).length;
    const upcoming = assignments.filter(
      (item) => String(item.startDate).slice(0, 10) > today,
    ).length;
    let assignedDays = 0;
    for (const item of assignments) {
      const start = String(item.startDate).slice(0, 10) < today ? today : String(item.startDate).slice(0, 10);
      const end = String(item.endDate).slice(0, 10) > windowEnd ? windowEnd : String(item.endDate).slice(0, 10);
      if (start <= end) assignedDays += daysInclusive(start, end);
    }
    const utilization = Math.min(200, Math.round((assignedDays / 30) * 100));
    return {
      id: row.id,
      employeeCode: row.employeeCode,
      firstName: row.firstName,
      lastName: row.lastName,
      name: `${row.firstName} ${row.lastName}`,
      email: row.email,
      phone: row.phone,
      designationId: row.designationId,
      designationName: row.designationName,
      designationColor: row.designationColor,
      designationCategory: row.designationCategory,
      departmentId: row.departmentId,
      departmentName: row.departmentName,
      departmentColor: row.departmentColor,
      branchId: row.branchId,
      branchName: row.branchName,
      branchCode: row.branchCode,
      crewType: row.crewType,
      levelId: row.levelId,
      levelName: row.levelName,
      levelRank: row.levelRank,
      status: row.status,
      employmentType: row.employmentType,
      weeklyCapacityHours: row.weeklyCapacityHours,
      location: row.location,
      timezone: row.timezone,
      hireDate: row.hireDate ? String(row.hireDate).slice(0, 10) : null,
      avatarColor: row.avatarColor,
      photoUrl: photoUrl(row.id, row.photoUpdatedAt),
      notes: row.notes,
      nationality: row.nationality,
      dateOfBirth: row.dateOfBirth ? String(row.dateOfBirth).slice(0, 10) : null,
      emergencyContactName: row.emergencyContactName,
      emergencyContactPhone: row.emergencyContactPhone,
      activeAssignments: active,
      upcomingAssignments: upcoming,
      utilization,
      skills: skillsMap.get(row.id) ?? [],
    };
  });
}

export async function listEmployees(
  db: AppDatabase,
  user: AuthUser,
  filters: {
    q?: string;
    departmentId?: string;
    designationId?: string;
    branchId?: string;
    levelId?: string;
    crewType?: string;
    status?: string;
    page: number;
    pageSize: number;
  },
): Promise<Paginated<EmployeeSummary>> {
  const conditions: SQL[] = [];
  const scope = crewScopeCondition(user);
  if (scope) conditions.push(scope);
  if (filters.q) {
    const term = `%${filters.q}%`;
    conditions.push(
      or(
        ilike(employees.firstName, term),
        ilike(employees.lastName, term),
        ilike(employees.email, term),
        ilike(employees.employeeCode, term),
        ilike(designations.name, term),
      )!,
    );
  }
  if (filters.departmentId) conditions.push(eq(employees.departmentId, filters.departmentId));
  if (filters.designationId) conditions.push(eq(employees.designationId, filters.designationId));
  if (filters.branchId) conditions.push(eq(employees.branchId, filters.branchId));
  if (filters.levelId) conditions.push(eq(designations.levelId, filters.levelId));
  if (filters.crewType) conditions.push(eq(employees.crewType, filters.crewType as never));
  if (filters.status) conditions.push(inArray(employees.status, filters.status.split(",") as never));
  const where = conditions.length ? and(...conditions) : undefined;

  const countRows = await db
    .select({ total: count() })
    .from(employees)
    .innerJoin(designations, eq(designations.id, employees.designationId))
    .where(where);
  const total = Number(countRows[0]?.total ?? 0);

  const rows = await db
    .select(employeeColumns())
    .from(employees)
    .innerJoin(designations, eq(designations.id, employees.designationId))
    .innerJoin(departments, eq(departments.id, employees.departmentId))
    .leftJoin(branches, eq(branches.id, employees.branchId))
    .leftJoin(crewLevels, eq(crewLevels.id, designations.levelId))
    .where(where)
    // Most senior first, so each department reads top-down like its hierarchy.
    .orderBy(sql`${crewLevels.rank} asc nulls last`, asc(employees.firstName), asc(employees.lastName))
    .limit(filters.pageSize)
    .offset((filters.page - 1) * filters.pageSize);

  return {
    items: await enrich(db, rows as EmployeeBase[]),
    page: filters.page,
    pageSize: filters.pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / filters.pageSize)),
  };
}

export async function getEmployeeDetail(
  db: AppDatabase,
  user: AuthUser,
  id: string,
): Promise<EmployeeDetail> {
  await assertCrewAccess(db, user, id);
  const [row] = await db
    .select(employeeColumns())
    .from(employees)
    .innerJoin(designations, eq(designations.id, employees.designationId))
    .innerJoin(departments, eq(departments.id, employees.departmentId))
    .leftJoin(branches, eq(branches.id, employees.branchId))
    .leftJoin(crewLevels, eq(crewLevels.id, designations.levelId))
    .where(eq(employees.id, id))
    .limit(1);
  if (!row) throw new NotFoundError("Crew member not found.");

  const [summary, assignments, availability, history, documents, assets, visas] = await Promise.all([
    enrich(db, [row as EmployeeBase]),
    selectAssignments(db, { where: eq(projectAssignments.employeeId, id) }),
    listAvailability(db, { employeeId: id, from: addDaysOnly(todayDateOnly(), -365), to: addDaysOnly(todayDateOnly(), 365) }),
    listHistory(db, user, { employeeId: id, page: 1, pageSize: 40 }),
    listDocuments(db, user, id),
    listAssets(db, id),
    listVisas(db, user, id),
  ]);

  const pastProjectsMap = new Map<string, { projectId: string; projectName: string; projectCode: string; startDate: string; endDate: string }>();
  for (const assignment of assignments) {
    if (assignment.endDate < todayDateOnly() && !pastProjectsMap.has(assignment.projectId)) {
      pastProjectsMap.set(assignment.projectId, {
        projectId: assignment.projectId,
        projectName: assignment.projectName,
        projectCode: assignment.projectCode,
        startDate: assignment.startDate,
        endDate: assignment.endDate,
      });
    }
  }

  return {
    ...summary[0],
    documents,
    assets,
    visas,
    assignments,
    availability,
    history: history.items,
    pastProjects: [...pastProjectsMap.values()],
  };
}

async function generateEmployeeCode(db: AppDatabase) {
  const rows = await db.select({ code: employees.employeeCode }).from(employees);
  let max = 0;
  for (const row of rows) {
    const match = row.code.match(/(\d+)$/);
    if (match) max = Math.max(max, Number(match[1]));
  }
  return `EMP-${String(max + 1).padStart(4, "0")}`;
}

export async function createEmployee(
  db: AppDatabase,
  user: AuthUser,
  input: Record<string, unknown> & {
    firstName: string;
    lastName: string;
    email: string;
    departmentId: string;
    designationId: string;
    branchId: string;
    skillIds?: string[];
  },
  meta: RequestMeta = {},
): Promise<EmployeeDetail> {
  assertScopeAllows(user, { departmentId: input.departmentId, branchId: input.branchId });
  const existing = await db
    .select({ id: employees.id })
    .from(employees)
    .where(eq(employees.email, input.email))
    .limit(1);
  if (existing.length) throw new ConflictError("A crew member with this email already exists.");

  const code = (input.employeeCode as string | undefined) ?? (await generateEmployeeCode(db));

  const id = await db.transaction(async (tx) => {
    const txdb = tx as unknown as AppDatabase;
    const [row] = await tx
      .insert(employees)
      .values({
        employeeCode: code,
        firstName: input.firstName,
        lastName: input.lastName,
        email: input.email,
        phone: (input.phone as string | null) ?? null,
        designationId: input.designationId,
        departmentId: input.departmentId,
        branchId: input.branchId,
        crewType: (input.crewType as "staff") ?? "staff",
        status: (input.status as "active") ?? "active",
        employmentType: (input.employmentType as "full_time") ?? "full_time",
        weeklyCapacityHours: (input.weeklyCapacityHours as number) ?? 40,
        location: (input.location as string | null) ?? null,
        timezone: (input.timezone as string) ?? "UTC",
        hireDate: (input.hireDate as string | null) ?? null,
        avatarColor: (input.avatarColor as string) ?? "#6366f1",
        notes: (input.notes as string | null) ?? null,
        nationality: (input.nationality as string | null) ?? null,
        dateOfBirth: (input.dateOfBirth as string | null) ?? null,
        emergencyContactName: (input.emergencyContactName as string | null) ?? null,
        emergencyContactPhone: (input.emergencyContactPhone as string | null) ?? null,
      })
      .returning({ id: employees.id });

    if (input.skillIds?.length) {
      await tx.insert(employeeSkills).values(
        input.skillIds.map((skillId) => ({ employeeId: row.id, skillId })),
      );
    }

    await writeAudit(txdb, {
      actorId: user.id,
      action: "employee.created",
      entityType: "employee",
      entityId: row.id,
      summary: `Created team profile ${code} — ${input.firstName} ${input.lastName}.`,
      after: input,
      ...meta,
    });
    return row.id;
  });

  return getEmployeeDetail(db, user, id);
}

/**
 * Refuse to deactivate someone who is still booked today or later: their bookings
 * would stay live but vanish from the calendar. They must be released or replaced first.
 */
async function assertNoUpcomingBookings(db: AppDatabase, employeeId: string, name: string) {
  const upcoming = await selectAssignments(db, {
    where: and(
      eq(projectAssignments.employeeId, employeeId),
      ne(projectAssignments.status, "cancelled"),
      gte(projectAssignments.endDate, todayDateOnly()),
    ),
  });
  if (!upcoming.length) return;
  const list = upcoming.map((row) => `${row.projectName} (${row.startDate} → ${row.endDate})`).join(", ");
  throw new ConflictError(
    `${name} still has ${upcoming.length} upcoming booking${upcoming.length === 1 ? "" : "s"}: ${list}. ` +
      "Release, replace or cancel them before deactivating.",
    {
      upcomingAssignments: upcoming.map((row) => ({
        id: row.id,
        projectId: row.projectId,
        projectName: row.projectName,
        startDate: row.startDate,
        endDate: row.endDate,
      })),
    },
  );
}

export async function updateEmployee(
  db: AppDatabase,
  user: AuthUser,
  id: string,
  patch: Record<string, unknown> & { skillIds?: string[] },
  meta: RequestMeta = {},
): Promise<EmployeeDetail> {
  await assertCrewAccess(db, user, id);
  const [current] = await db.select().from(employees).where(eq(employees.id, id)).limit(1);
  if (!current) throw new NotFoundError("Crew member not found.");
  // The row is written to the audit log below; the photo itself has no place there.
  delete (current as Partial<typeof current>).photo;
  const nextDepartmentId = (patch.departmentId as string) ?? current.departmentId;
  const nextBranchId = patch.branchId !== undefined ? (patch.branchId as string | null) : current.branchId;
  if (nextDepartmentId !== current.departmentId || nextBranchId !== current.branchId) {
    assertScopeAllows(user, { departmentId: nextDepartmentId, branchId: nextBranchId });
  }
  if (patch.status === "inactive" && current.status !== "inactive") {
    await assertNoUpcomingBookings(db, id, `${current.firstName} ${current.lastName}`);
  }

  await db.transaction(async (tx) => {
    const txdb = tx as unknown as AppDatabase;
    await tx
      .update(employees)
      .set({
        firstName: (patch.firstName as string) ?? current.firstName,
        lastName: (patch.lastName as string) ?? current.lastName,
        email: (patch.email as string) ?? current.email,
        phone: patch.phone !== undefined ? (patch.phone as string | null) : current.phone,
        designationId: (patch.designationId as string) ?? current.designationId,
        departmentId: nextDepartmentId,
        branchId: nextBranchId,
        crewType: (patch.crewType as "staff") ?? current.crewType,
        status: (patch.status as "active") ?? current.status,
        employmentType: (patch.employmentType as "full_time") ?? current.employmentType,
        weeklyCapacityHours: (patch.weeklyCapacityHours as number) ?? current.weeklyCapacityHours,
        location: patch.location !== undefined ? (patch.location as string | null) : current.location,
        timezone: (patch.timezone as string) ?? current.timezone,
        hireDate: patch.hireDate !== undefined ? (patch.hireDate as string | null) : current.hireDate,
        avatarColor: (patch.avatarColor as string) ?? current.avatarColor,
        notes: patch.notes !== undefined ? (patch.notes as string | null) : current.notes,
        nationality: patch.nationality !== undefined ? (patch.nationality as string | null) : current.nationality,
        dateOfBirth: patch.dateOfBirth !== undefined ? (patch.dateOfBirth as string | null) : current.dateOfBirth,
        emergencyContactName:
          patch.emergencyContactName !== undefined
            ? (patch.emergencyContactName as string | null)
            : current.emergencyContactName,
        emergencyContactPhone:
          patch.emergencyContactPhone !== undefined
            ? (patch.emergencyContactPhone as string | null)
            : current.emergencyContactPhone,
        updatedAt: new Date(),
      })
      .where(eq(employees.id, id));

    if (patch.skillIds) {
      await tx.delete(employeeSkills).where(eq(employeeSkills.employeeId, id));
      if (patch.skillIds.length) {
        await tx.insert(employeeSkills).values(
          patch.skillIds.map((skillId) => ({ employeeId: id, skillId })),
        );
      }
    }

    await writeAudit(txdb, {
      actorId: user.id,
      action: "employee.updated",
      entityType: "employee",
      entityId: id,
      summary: `Updated team profile ${current.employeeCode}.`,
      before: current,
      after: patch,
      ...meta,
    });
  });

  // A move to a branch in another country changes which of their jobs count as travel.
  if (nextBranchId !== current.branchId) await syncTripsForEmployee(db, user.id, id);
  return getEmployeeDetail(db, user, id);
}

/* ------------------------------------------------------------------ */
/* Photos                                                              */
/* ------------------------------------------------------------------ */

// Photos are cut to a small square in the browser before upload; this is the ceiling for the data URL.
const MAX_PHOTO_CHARS = 400_000;
const PHOTO_PATTERN = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

/** The photo's address carries its update time, so browsers can keep it cached until it changes. */
export function photoUrl(employeeId: string, updatedAt: Date | string | null | undefined) {
  if (!updatedAt) return null;
  return `/api/employees/${employeeId}/photo?v=${new Date(updatedAt).getTime()}`;
}

export async function getEmployeePhoto(db: AppDatabase, user: AuthUser, id: string) {
  await assertCrewAccess(db, user, id);
  const [row] = await db.select({ photo: employees.photo }).from(employees).where(eq(employees.id, id)).limit(1);
  const match = row?.photo?.match(/^data:(image\/[a-z]+);base64,(.+)$/);
  if (!match) throw new NotFoundError("No photo for this crew member.");
  return { contentType: match[1], bytes: Buffer.from(match[2], "base64") };
}

export async function setEmployeePhoto(
  db: AppDatabase,
  user: AuthUser,
  id: string,
  photo: string | null,
  meta: RequestMeta = {},
) {
  await assertCrewAccess(db, user, id);
  if (photo !== null && (photo.length > MAX_PHOTO_CHARS || !PHOTO_PATTERN.test(photo))) {
    throw new ValidationError("Use a JPG, PNG or WebP picture. It is resized before upload; if this keeps happening, try a smaller picture.");
  }
  const [row] = await db
    .update(employees)
    .set({ photo, photoUpdatedAt: photo ? new Date() : null, updatedAt: new Date() })
    .where(eq(employees.id, id))
    .returning({ code: employees.employeeCode, firstName: employees.firstName, lastName: employees.lastName, photoUpdatedAt: employees.photoUpdatedAt });
  if (!row) throw new NotFoundError("Crew member not found.");
  await writeAudit(db, {
    actorId: user.id,
    action: photo ? "employee.photo_set" : "employee.photo_removed",
    entityType: "employee",
    entityId: id,
    summary: `${photo ? "Updated" : "Removed"} the photo of ${row.code} — ${row.firstName} ${row.lastName}.`,
    ...meta,
  });
  return { photoUrl: photoUrl(id, row.photoUpdatedAt) };
}

export async function deactivateEmployee(
  db: AppDatabase,
  user: AuthUser,
  id: string,
  meta: RequestMeta = {},
) {
  await assertCrewAccess(db, user, id);
  const [current] = await db.select().from(employees).where(eq(employees.id, id)).limit(1);
  if (!current) throw new NotFoundError("Crew member not found.");

  const [assignmentCount] = await db
    .select({ total: count() })
    .from(projectAssignments)
    // Cancelled bookings still reference this person (and their history), so they count too:
    // anyone who was ever booked is deactivated, never hard-deleted.
    .where(eq(projectAssignments.employeeId, id));

  if (Number(assignmentCount?.total ?? 0) > 0) {
    await assertNoUpcomingBookings(db, id, `${current.firstName} ${current.lastName}`);
    await db
      .update(employees)
      .set({ status: "inactive", updatedAt: new Date() })
      .where(eq(employees.id, id));
    await writeAudit(db, {
      actorId: user.id,
      action: "employee.deactivated",
      entityType: "employee",
      entityId: id,
      summary: `${current.employeeCode} deactivated (historical assignments preserved).`,
      ...meta,
    });
    return { deactivated: true as const };
  }

  await db.transaction(async (tx) => {
    const txdb = tx as unknown as AppDatabase;
    await tx.delete(employeeSkills).where(eq(employeeSkills.employeeId, id));
    await tx.delete(employees).where(eq(employees.id, id));
    await writeAudit(txdb, {
      actorId: user.id,
      action: "employee.deleted",
      entityType: "employee",
      entityId: id,
      summary: `${current.employeeCode} deleted (no historical assignments).`,
      ...meta,
    });
  });
  return { deactivated: false as const };
}

/* ------------------------------------------------------------------ */
/* Availability                                                        */
/* ------------------------------------------------------------------ */

export async function listAvailability(
  db: AppDatabase,
  filters: { employeeId?: string; from?: string; to?: string },
  user?: Pick<AuthUser, "crewScope">,
): Promise<AvailabilityRow[]> {
  const conditions: SQL[] = [];
  const scope = user ? crewScopeCondition(user) : undefined;
  if (scope) conditions.push(scope);
  if (filters.employeeId) conditions.push(eq(employeeAvailability.employeeId, filters.employeeId));
  if (filters.from) conditions.push(gte(employeeAvailability.endDate, filters.from));
  if (filters.to) conditions.push(lte(employeeAvailability.startDate, filters.to));
  const rows = await db
    .select({
      id: employeeAvailability.id,
      employeeId: employeeAvailability.employeeId,
      employeeFirst: employees.firstName,
      employeeLast: employees.lastName,
      startDate: employeeAvailability.startDate,
      endDate: employeeAvailability.endDate,
      type: employeeAvailability.type,
      status: employeeAvailability.status,
      reason: employeeAvailability.reason,
      createdAt: employeeAvailability.createdAt,
    })
    .from(employeeAvailability)
    .innerJoin(employees, eq(employees.id, employeeAvailability.employeeId))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(asc(employeeAvailability.startDate));

  return rows.map((row) => ({
    id: row.id,
    employeeId: row.employeeId,
    employeeName: `${row.employeeFirst} ${row.employeeLast}`,
    startDate: String(row.startDate).slice(0, 10),
    endDate: String(row.endDate).slice(0, 10),
    type: row.type,
    status: row.status,
    reason: row.reason,
    createdByName: null,
    createdAt: new Date(row.createdAt).toISOString(),
  }));
}

export async function createAvailability(
  db: AppDatabase,
  user: AuthUser,
  input: {
    employeeId: string;
    startDate: string;
    endDate: string;
    type?: string;
    status?: string;
    reason?: string | null;
  },
  meta: RequestMeta = {},
) {
  await assertCrewAccess(db, user, input.employeeId);
  if (input.startDate > input.endDate) {
    throw new ConflictError("Availability end date must be on or after the start date.");
  }
  const [row] = await db
    .insert(employeeAvailability)
    .values({
      employeeId: input.employeeId,
      startDate: input.startDate,
      endDate: input.endDate,
      type: (input.type as "leave") ?? "leave",
      status: (input.status as "approved") ?? "approved",
      reason: input.reason ?? null,
      createdById: user.id,
    })
    .returning({ id: employeeAvailability.id });

  await writeAudit(db, {
    actorId: user.id,
    action: "availability.created",
    entityType: "employee_availability",
    entityId: row.id,
    summary: `Blocked ${input.startDate} → ${input.endDate} (${input.type ?? "leave"}).`,
    after: input,
    ...meta,
  });
  return { id: row.id };
}

export async function deleteAvailability(
  db: AppDatabase,
  user: AuthUser,
  id: string,
  meta: RequestMeta = {},
) {
  const [current] = await db
    .select({ employeeId: employeeAvailability.employeeId })
    .from(employeeAvailability)
    .where(eq(employeeAvailability.id, id))
    .limit(1);
  if (!current) throw new NotFoundError("Availability block not found.");
  await assertCrewAccess(db, user, current.employeeId);
  await db.delete(employeeAvailability).where(eq(employeeAvailability.id, id));
  await writeAudit(db, {
    actorId: user.id,
    action: "availability.deleted",
    entityType: "employee_availability",
    entityId: id,
    summary: "Availability block removed.",
    ...meta,
  });
  return { ok: true };
}

export async function employeeLookups(db: AppDatabase) {
  const [departmentRows, designationRows, skillRows] = await Promise.all([
    db.select({ id: departments.id, name: departments.name, color: departments.color }).from(departments).orderBy(departments.name),
    db
      .select({ id: designations.id, name: designations.name, color: designations.color, category: designations.category, isManagerial: designations.isManagerial })
      .from(designations)
      .orderBy(designations.name),
    db.select({ id: skills.id, name: skills.name, category: skills.category }).from(skills).orderBy(skills.name),
  ]);
  return { departments: departmentRows, designations: designationRows, skills: skillRows };
}

export async function employeeCounts(db: AppDatabase) {
  const rows = await db
    .select({ status: employees.status, total: count() })
    .from(employees)
    .groupBy(employees.status);
  return rows;
}
