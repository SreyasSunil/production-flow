import { and, asc, count, desc, eq, gte, inArray, lte, ne, or, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import {
  departments,
  designations,
  employees,
  projectAssignments,
  projects,
} from "@/server/db/schema";
import type { AuthUser } from "@/lib/auth";
import { assertProjectAccess, visibleProjectCondition } from "@/server/authz";
import { assertCrewAccess } from "@/server/scope";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "@/lib/errors";
import { detectConflicts, hasBlockingConflicts, conflictSummaryText } from "@/server/assignments/conflicts";
import { notifyAssignmentStakeholders, recordAssignmentEvent, writeAudit } from "@/server/events";
import { selectAssignments, mapAssignment } from "@/server/repository";
import { formatRange } from "@/lib/dates";
import { syncTripForAssignment } from "@/server/services/travel";
import type { AssignmentRow, Conflict, Paginated } from "@/lib/types";

export type RequestMeta = { ip?: string | null; userAgent?: string | null };

function splitList(value?: string) {
  if (!value) return [];
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

const ORDER_COLUMNS = {
  startDate: projectAssignments.startDate,
  createdAt: projectAssignments.createdAt,
  employee: employees.firstName,
  project: projects.name,
} as const;

export async function listAssignments(
  db: AppDatabase,
  user: AuthUser,
  filters: {
    q?: string;
    projectId?: string;
    employeeId?: string;
    designationId?: string;
    departmentId?: string;
    status?: string;
    from?: string;
    to?: string;
    page: number;
    pageSize: number;
    sort?: keyof typeof ORDER_COLUMNS;
    dir?: "asc" | "desc";
  },
): Promise<Paginated<AssignmentRow>> {
  const conditions: SQL[] = [];
  const scope = visibleProjectCondition(db, user);
  if (scope) conditions.push(scope);
  if (filters.projectId) conditions.push(eq(projectAssignments.projectId, filters.projectId));
  if (filters.employeeId) conditions.push(eq(projectAssignments.employeeId, filters.employeeId));
  if (filters.designationId) conditions.push(eq(projectAssignments.designationId, filters.designationId));
  if (filters.departmentId) conditions.push(eq(employees.departmentId, filters.departmentId));
  const statuses = splitList(filters.status);
  if (statuses.length) conditions.push(inArray(projectAssignments.status, statuses as never));
  if (filters.from) conditions.push(gte(projectAssignments.endDate, filters.from));
  if (filters.to) conditions.push(lte(projectAssignments.startDate, filters.to));
  if (filters.q) {
    const term = `%${filters.q.toLowerCase()}%`;
    conditions.push(
      or(
        sql`lower(${employees.firstName} || ' ' || ${employees.lastName}) like ${term}`,
        sql`lower(${projects.name}) like ${term}`,
        sql`lower(${projects.projectCode}) like ${term}`,
      )!,
    );
  }
  const where = conditions.length ? and(...conditions) : undefined;

  const countRows = await db
    .select({ value: count() })
    .from(projectAssignments)
    .innerJoin(projects, eq(projects.id, projectAssignments.projectId))
    .innerJoin(employees, eq(employees.id, projectAssignments.employeeId))
    .where(where);
  const total = Number(countRows[0]?.value ?? 0);

  const orderColumn = ORDER_COLUMNS[filters.sort ?? "startDate"] ?? projectAssignments.startDate;
  const items = await selectAssignments(db, {
    where,
    limit: filters.pageSize,
    offset: (filters.page - 1) * filters.pageSize,
    orderBy: filters.dir === "desc" ? desc(orderColumn) : asc(orderColumn),
  });

  return {
    items,
    page: filters.page,
    pageSize: filters.pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / filters.pageSize)),
  };
}

export async function getAssignment(db: AppDatabase, id: string): Promise<AssignmentRow> {
  const [row] = await selectAssignments(db, { where: eq(projectAssignments.id, id), limit: 1 });
  if (!row) throw new NotFoundError("Assignment not found.");
  return row;
}

export async function previewConflicts(
  db: AppDatabase,
  user: AuthUser,
  input: {
    projectId: string;
    employeeId: string;
    startDate: string;
    endDate: string;
    excludeAssignmentId?: string;
  },
): Promise<{ conflicts: Conflict[]; canOverride: boolean }> {
  await assertProjectAccess(db, user, input.projectId, "view");
  const conflicts = await detectConflicts(db, input);
  return {
    conflicts,
    canOverride: user.permissions.includes("assignments.override_conflicts"),
  };
}

function snapshot(row: {
  employeeId: string;
  designationId: string;
  startDate: string;
  endDate: string;
  status: string;
  notes: string | null;
}) {
  return {
    previousEmployeeId: row.employeeId,
    previousRoleId: row.designationId,
    previousStartDate: row.startDate,
    previousEndDate: row.endDate,
    previousStatus: row.status as "planned",
    previousNotes: row.notes,
  };
}

function validateOverride(
  user: AuthUser,
  conflicts: Conflict[],
  override: boolean,
  reason: string | null | undefined,
) {
  if (!hasBlockingConflicts(conflicts)) return;
  if (!override) {
    throw new ConflictError("This allocation has scheduling conflicts that must be resolved.", {
      conflicts,
    });
  }
  if (!user.permissions.includes("assignments.override_conflicts")) {
    throw new ForbiddenError("You are not allowed to override scheduling conflicts.");
  }
  if (!reason || reason.trim().length < 10) {
    throw new ValidationError("An override requires a written justification of at least 10 characters.");
  }
}

export async function createAssignment(
  db: AppDatabase,
  user: AuthUser,
  input: {
    projectId: string;
    employeeId: string;
    designationId: string;
    startDate: string;
    endDate: string;
    status?: string;
    isLead?: boolean;
    notes?: string | null;
    reason?: string | null;
    overrideConflicts?: boolean;
    overrideReason?: string | null;
  },
  meta: RequestMeta = {},
): Promise<AssignmentRow> {
  const project = await assertProjectAccess(db, user, input.projectId, "manage");
  await assertCrewAccess(db, user, input.employeeId);
  const conflicts = await detectConflicts(db, {
    employeeId: input.employeeId,
    projectId: input.projectId,
    startDate: input.startDate,
    endDate: input.endDate,
    designationId: input.designationId,
  });
  validateOverride(user, conflicts, Boolean(input.overrideConflicts), input.overrideReason);

  const status = (input.status ?? "planned") as "planned";

  const created = await db.transaction(async (tx) => {
    const txdb = tx as unknown as AppDatabase;
    const [row] = await tx
      .insert(projectAssignments)
      .values({
        projectId: input.projectId,
        employeeId: input.employeeId,
        designationId: input.designationId,
        startDate: input.startDate,
        endDate: input.endDate,
        status,
        isLead: input.isLead ?? false,
        notes: input.notes ?? null,
        assignedById: user.id,
        overrideConflicts: Boolean(input.overrideConflicts),
        overrideReason: input.overrideConflicts ? input.overrideReason ?? null : null,
      })
      .returning({ id: projectAssignments.id });

    await recordAssignmentEvent(txdb, {
      assignmentId: row.id,
      employeeId: input.employeeId,
      projectId: input.projectId,
      changeType: "created",
      newEmployeeId: input.employeeId,
      newRoleId: input.designationId,
      newStartDate: input.startDate,
      newEndDate: input.endDate,
      newStatus: status,
      newNotes: input.notes ?? null,
      reason: input.reason ?? (input.overrideConflicts ? input.overrideReason : "Initial allocation"),
      overrideConflicts: Boolean(input.overrideConflicts),
      conflictSummary: conflicts.length ? conflicts : null,
      changedById: user.id,
    });

    await writeAudit(txdb, {
      actorId: user.id,
      action: "assignment.created",
      entityType: "project_assignment",
      entityId: row.id,
      summary: `Assigned ${input.employeeId} to ${project.name} (${formatRange(input.startDate, input.endDate)}).`,
      after: { ...input, status },
      ...meta,
    });

    await notifyAssignmentStakeholders(txdb, {
      employeeId: input.employeeId,
      projectId: input.projectId,
      actorId: user.id,
      type: input.overrideConflicts ? "conflict" : "assignment",
      title: input.overrideConflicts ? "Conflict override recorded" : "New assignment",
      body: `You were assigned to ${project.name} from ${formatRange(input.startDate, input.endDate)}.`,
      link: `/projects/${input.projectId}`,
    });

    return row.id;
  });

  // A job abroad gets its trip (and visa day count) straight away.
  await syncTripForAssignment(db, user.id, created);
  return getAssignment(db, created);
}

export async function updateAssignment(
  db: AppDatabase,
  user: AuthUser,
  id: string,
  patch: {
    employeeId?: string;
    designationId?: string;
    startDate?: string;
    endDate?: string;
    status?: string;
    isLead?: boolean;
    notes?: string | null;
    reason?: string | null;
    overrideConflicts?: boolean;
    overrideReason?: string | null;
    expectedVersion?: number;
  },
  meta: RequestMeta = {},
): Promise<AssignmentRow> {
  const current = await getAssignment(db, id);
  const project = await assertProjectAccess(db, user, current.projectId, "manage");
  await assertCrewAccess(db, user, current.employeeId);
  if (patch.employeeId && patch.employeeId !== current.employeeId) await assertCrewAccess(db, user, patch.employeeId);

  if (patch.expectedVersion && patch.expectedVersion !== current.version) {
    throw new ConflictError(
      "This assignment was changed by someone else. Refresh and try again.",
      { currentVersion: current.version },
    );
  }

  const employeeId = patch.employeeId ?? current.employeeId;
  const designationId = patch.designationId ?? current.designationId;
  const startDate = patch.startDate ?? current.startDate;
  const endDate = patch.endDate ?? current.endDate;
  const status = patch.status ?? current.status;
  if (startDate > endDate) {
    throw new ValidationError("Assignment end date must be on or after the start date.");
  }

  const allocationChanged =
    employeeId !== current.employeeId || startDate !== current.startDate || endDate !== current.endDate;

  let conflicts: Conflict[] = [];
  if (allocationChanged) {
    conflicts = await detectConflicts(db, {
      employeeId,
      projectId: current.projectId,
      startDate,
      endDate,
      excludeAssignmentId: id,
      designationId,
    });
    validateOverride(
      user,
      conflicts,
      Boolean(patch.overrideConflicts ?? current.overrideConflicts),
      patch.overrideReason ?? current.overrideReason,
    );
  }

  let changeType:
    | "updated"
    | "dates_changed"
    | "extended"
    | "shortened"
    | "role_changed"
    | "reassigned"
    | "cancelled"
    | "restored"
    | "status_changed"
    | "notes_updated" = "updated";

  if (employeeId !== current.employeeId) changeType = "reassigned";
  else if (designationId !== current.designationId) changeType = "role_changed";
  else if (startDate !== current.startDate || endDate !== current.endDate) {
    const grew = endDate > current.endDate || startDate < current.startDate;
    const shrank = endDate < current.endDate || startDate > current.startDate;
    changeType = grew && !shrank ? "extended" : shrank && !grew ? "shortened" : "dates_changed";
  } else if (status !== current.status) {
    changeType = status === "cancelled" ? "cancelled" : current.status === "cancelled" ? "restored" : "status_changed";
  } else if ((patch.notes ?? null) !== current.notes) changeType = "notes_updated";

  const prev = snapshot(current);
  const nextNotes = patch.notes !== undefined ? patch.notes : current.notes;
  const overrideConflicts = Boolean(patch.overrideConflicts ?? current.overrideConflicts);
  const overrideReason =
    patch.overrideReason !== undefined ? patch.overrideReason : current.overrideReason;

  await db.transaction(async (tx) => {
    const txdb = tx as unknown as AppDatabase;
    const updated = await tx
      .update(projectAssignments)
      .set({
        employeeId,
        designationId,
        startDate,
        endDate,
        status: status as "planned",
        isLead: patch.isLead ?? current.isLead,
        notes: nextNotes,
        overrideConflicts,
        overrideReason: overrideConflicts ? overrideReason : null,
        version: sql`${projectAssignments.version} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(projectAssignments.id, id))
      .returning({ id: projectAssignments.id });

    if (!updated.length) throw new NotFoundError("Assignment not found.");

    await recordAssignmentEvent(txdb, {
      assignmentId: id,
      employeeId,
      projectId: current.projectId,
      changeType,
      ...prev,
      newEmployeeId: employeeId,
      newRoleId: designationId,
      newStartDate: startDate,
      newEndDate: endDate,
      newStatus: status as "planned",
      newNotes: nextNotes,
      reason: patch.reason ?? null,
      overrideConflicts,
      conflictSummary: conflicts.length ? conflicts : null,
      changedById: user.id,
    });

    await writeAudit(txdb, {
      actorId: user.id,
      action: `assignment.${changeType}`,
      entityType: "project_assignment",
      entityId: id,
      summary: `${changeType.replace("_", " ")} on ${project.name}.`,
      before: current,
      after: { employeeId, designationId, startDate, endDate, status, notes: nextNotes },
      ...meta,
    });

    await notifyAssignmentStakeholders(txdb, {
      employeeId,
      projectId: current.projectId,
      actorId: user.id,
      type: conflicts.some((c) => c.severity === "error") ? "conflict" : "assignment",
      title:
        changeType === "reassigned"
          ? "Assignment reassigned"
          : changeType === "cancelled"
            ? "Assignment cancelled"
            : "Assignment updated",
      body: `${project.name}: ${formatRange(startDate, endDate)} (${status}).`,
      link: `/projects/${current.projectId}`,
    });
  });

  await syncTripForAssignment(db, user.id, id);
  return getAssignment(db, id);
}

export async function cancelAssignment(
  db: AppDatabase,
  user: AuthUser,
  id: string,
  reason: string,
  meta: RequestMeta = {},
) {
  if (!reason || reason.trim().length < 5) {
    throw new ValidationError("Provide a cancellation reason (at least 5 characters).");
  }
  return updateAssignment(db, user, id, { status: "cancelled", reason }, meta);
}

export async function replaceAssignment(
  db: AppDatabase,
  user: AuthUser,
  id: string,
  input: { employeeId: string; reason: string; overrideConflicts?: boolean; overrideReason?: string | null },
  meta: RequestMeta = {},
) {
  const current = await getAssignment(db, id);
  const [designation] = await db
    .select({ id: designations.id })
    .from(designations)
    .innerJoin(employees, eq(employees.designationId, designations.id))
    .where(eq(employees.id, input.employeeId))
    .limit(1);

  return updateAssignment(
    db,
    user,
    id,
    {
      employeeId: input.employeeId,
      designationId: designation?.id ?? current.designationId,
      reason: input.reason,
      overrideConflicts: input.overrideConflicts,
      overrideReason: input.overrideReason,
    },
    meta,
  );
}

export async function bulkAssign(
  db: AppDatabase,
  user: AuthUser,
  input: {
    projectId: string;
    employeeIds: string[];
    designationId: string;
    startDate: string;
    endDate: string;
    status?: string;
    notes?: string | null;
    overrideConflicts?: boolean;
    overrideReason?: string | null;
  },
  meta: RequestMeta = {},
): Promise<{ created: number; conflicts: Array<{ employeeId: string; employeeName: string; conflicts: Conflict[] }> }> {
  const project = await assertProjectAccess(db, user, input.projectId, "manage");
  for (const employeeId of input.employeeIds) await assertCrewAccess(db, user, employeeId);

  const conflictsByEmployee: Array<{ employeeId: string; employeeName: string; conflicts: Conflict[] }> = [];
  for (const employeeId of input.employeeIds) {
    const conflicts = await detectConflicts(db, {
      employeeId,
      projectId: input.projectId,
      startDate: input.startDate,
      endDate: input.endDate,
      designationId: input.designationId,
    });
    if (conflicts.length) {
      const [emp] = await db
        .select({ first: employees.firstName, last: employees.lastName })
        .from(employees)
        .where(eq(employees.id, employeeId))
        .limit(1);
      conflictsByEmployee.push({
        employeeId,
        employeeName: emp ? `${emp.first} ${emp.last}` : employeeId,
        conflicts,
      });
    }
  }

  const blocking = conflictsByEmployee.filter((item) =>
    item.conflicts.some((conflict) => conflict.severity === "error"),
  );
  if (blocking.length) {
    if (!input.overrideConflicts) {
      throw new ConflictError("Some crew members have scheduling conflicts.", {
        conflicts: conflictsByEmployee,
      });
    }
    if (!user.permissions.includes("assignments.override_conflicts")) {
      throw new ForbiddenError("You are not allowed to override scheduling conflicts.");
    }
    if (!input.overrideReason || input.overrideReason.trim().length < 10) {
      throw new ValidationError("An override requires a written justification of at least 10 characters.");
    }
  }

  const status = (input.status ?? "planned") as "planned";
  const createdIds: string[] = [];

  await db.transaction(async (tx) => {
    const txdb = tx as unknown as AppDatabase;
    for (const employeeId of input.employeeIds) {
      const [row] = await tx
        .insert(projectAssignments)
        .values({
          projectId: input.projectId,
          employeeId,
          designationId: input.designationId,
          startDate: input.startDate,
          endDate: input.endDate,
          status,
          notes: input.notes ?? null,
          assignedById: user.id,
          overrideConflicts: Boolean(input.overrideConflicts),
          overrideReason: input.overrideConflicts ? input.overrideReason ?? null : null,
        })
        .returning({ id: projectAssignments.id });
      createdIds.push(row.id);

      const employeeConflict = conflictsByEmployee.find((c) => c.employeeId === employeeId);
      await recordAssignmentEvent(txdb, {
        assignmentId: row.id,
        employeeId,
        projectId: input.projectId,
        changeType: "created",
        newEmployeeId: employeeId,
        newRoleId: input.designationId,
        newStartDate: input.startDate,
        newEndDate: input.endDate,
        newStatus: status,
        newNotes: input.notes ?? null,
        reason: input.overrideReason ?? "Bulk allocation",
        overrideConflicts: Boolean(input.overrideConflicts),
        conflictSummary: employeeConflict?.conflicts ?? null,
        changedById: user.id,
      });
    }

    await writeAudit(txdb, {
      actorId: user.id,
      action: "assignment.bulk_created",
      entityType: "project",
      entityId: input.projectId,
      summary: `Bulk assigned ${input.employeeIds.length} crew members to ${project.name}.`,
      after: { ...input, status },
      ...meta,
    });

    await notifyAssignmentStakeholders(txdb, {
      employeeId: input.employeeIds[0],
      projectId: input.projectId,
      actorId: user.id,
      type: "assignment",
      title: "Bulk team assignment",
      body: `${input.employeeIds.length} crew members assigned to ${project.name} (${formatRange(input.startDate, input.endDate)}).`,
      link: `/projects/${input.projectId}`,
    });
  });

  for (const id of createdIds) await syncTripForAssignment(db, user.id, id);
  return { created: input.employeeIds.length, conflicts: conflictsByEmployee };
}

/** Assignment history scoped to a project (for project dashboards). */
export async function projectAssignmentHistory(
  db: AppDatabase,
  user: AuthUser,
  projectId: string,
  limit = 30,
) {
  await assertProjectAccess(db, user, projectId, "view");
  const { listHistory } = await import("@/server/services/history");
  const result = await listHistory(db, user, { projectId, page: 1, pageSize: limit });
  return result.items;
}

export async function activeAssignmentCounts(
  db: AppDatabase,
  employeeIds: string[],
  from: string,
  to: string,
) {
  if (!employeeIds.length) return new Map<string, number>();
  const rows = await db
    .select({
      employeeId: projectAssignments.employeeId,
      total: count(),
    })
    .from(projectAssignments)
    .where(
      and(
        inArray(projectAssignments.employeeId, employeeIds),
        ne(projectAssignments.status, "cancelled"),
        lte(projectAssignments.startDate, to),
        gte(projectAssignments.endDate, from),
      ),
    )
    .groupBy(projectAssignments.employeeId);
  return new Map(rows.map((row) => [row.employeeId, Number(row.total)]));
}

export function assignmentConflictSummary(conflicts: Conflict[]) {
  return conflictSummaryText(conflicts);
}
