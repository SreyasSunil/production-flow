import { and, asc, count, desc, eq, gte, ilike, inArray, lte, ne, or, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import {
  assignmentChangeEvents,
  clients,
  designations,
  employees,
  projectAssignments,
  projectMilestones,
  projectStaffingRequirements,
  projects,
  venues,
} from "@/server/db/schema";
import type { AuthUser } from "@/lib/auth";
import { assertProjectAccess, visibleProjectCondition } from "@/server/authz";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { writeAudit } from "@/server/events";
import { selectAssignments } from "@/server/repository";
import { addDaysOnly, daysInclusive, toDateOnly, todayDateOnly } from "@/lib/dates";
import type { ProjectDetail, ProjectSummary, StaffingRequirement } from "@/lib/types";
import type { ProjectStatus, Priority, ProjectType } from "@/lib/constants";
import { listHistory } from "@/server/services/history";
import { syncTripsForProject } from "@/server/services/travel";
import { countryName } from "@/lib/countries";

type RequestMeta = { ip?: string | null; userAgent?: string | null };

type ProjectBaseRow = {
  id: string;
  projectCode: string;
  name: string;
  status: ProjectStatus;
  priority: Priority;
  projectType: ProjectType;
  startDate: string;
  endDate: string;
  loadInDate: string | null;
  setupDate: string | null;
  rehearsalDate: string | null;
  showDate: string | null;
  strikeDate: string | null;
  loadOutDate: string | null;
  color: string | null;
  boardCode: string | null;
  country: string | null;
  archivedAt: Date | null;
  description: string | null;
  notes: string | null;
  timezone: string;
  createdById: string | null;
  createdAt: Date;
  updatedAt: Date;
  clientId: string | null;
  clientName: string | null;
  venueId: string | null;
  venueName: string | null;
  venueCity: string | null;
};

function baseColumns() {
  return {
    id: projects.id,
    projectCode: projects.projectCode,
    name: projects.name,
    status: projects.status,
    priority: projects.priority,
    projectType: projects.projectType,
    startDate: projects.startDate,
    endDate: projects.endDate,
    loadInDate: projects.loadInDate,
    setupDate: projects.setupDate,
    rehearsalDate: projects.rehearsalDate,
    showDate: projects.showDate,
    strikeDate: projects.strikeDate,
    loadOutDate: projects.loadOutDate,
    color: projects.color,
    boardCode: projects.boardCode,
    country: projects.country,
    archivedAt: projects.archivedAt,
    description: projects.description,
    notes: projects.notes,
    timezone: projects.timezone,
    createdById: projects.createdById,
    createdAt: projects.createdAt,
    updatedAt: projects.updatedAt,
    clientId: clients.id,
    clientName: clients.name,
    venueId: venues.id,
    venueName: venues.name,
    venueCity: venues.city,
  };
}

function projectProgress(status: ProjectStatus, start: string, end: string) {
  if (status === "completed") return 100;
  if (status === "cancelled") return 0;
  const today = todayDateOnly();
  if (today < toDateOnly(start)) return 0;
  if (today > toDateOnly(end)) return 100;
  const total = daysInclusive(start, end);
  const elapsed = daysInclusive(start, today);
  return Math.round((elapsed / total) * 100);
}

async function enrich(db: AppDatabase, rows: ProjectBaseRow[]): Promise<ProjectSummary[]> {
  if (!rows.length) return [];
  const ids = rows.map((row) => row.id);

  const assignmentCounts = await db
    .select({ projectId: projectAssignments.projectId, total: count() })
    .from(projectAssignments)
    .where(and(inArray(projectAssignments.projectId, ids), ne(projectAssignments.status, "cancelled")))
    .groupBy(projectAssignments.projectId);

  const filledRows = await db
    .select({
      projectId: projectAssignments.projectId,
      designationId: projectAssignments.designationId,
      filled: sql<number>`count(distinct ${projectAssignments.employeeId})`,
    })
    .from(projectAssignments)
    .where(and(inArray(projectAssignments.projectId, ids), ne(projectAssignments.status, "cancelled")))
    .groupBy(projectAssignments.projectId, projectAssignments.designationId);

  const requirementRows = await db
    .select({
      projectId: projectStaffingRequirements.projectId,
      designationId: projectStaffingRequirements.designationId,
      requiredCount: projectStaffingRequirements.requiredCount,
    })
    .from(projectStaffingRequirements)
    .where(inArray(projectStaffingRequirements.projectId, ids));

  const milestoneCounts = await db
    .select({ projectId: projectMilestones.projectId, total: count() })
    .from(projectMilestones)
    .where(inArray(projectMilestones.projectId, ids))
    .groupBy(projectMilestones.projectId);

  const assignmentMap = new Map(assignmentCounts.map((row) => [row.projectId, Number(row.total)]));
  const milestoneMap = new Map(milestoneCounts.map((row) => [row.projectId, Number(row.total)]));
  const filledMap = new Map(
    filledRows.map((row) => [`${row.projectId}:${row.designationId}`, Number(row.filled)]),
  );

  return rows.map((row) => {
    const requirements = requirementRows.filter((req) => req.projectId === row.id);
    const requiredHeadcount = requirements.reduce((sum, req) => sum + req.requiredCount, 0);
    const openPositions = requirements.reduce((sum, req) => {
      const filled = filledMap.get(`${row.id}:${req.designationId}`) ?? 0;
      return sum + Math.max(0, req.requiredCount - filled);
    }, 0);
    return {
      id: row.id,
      projectCode: row.projectCode,
      name: row.name,
      status: row.status,
      priority: row.priority,
      projectType: row.projectType,
      startDate: String(row.startDate).slice(0, 10),
      endDate: String(row.endDate).slice(0, 10),
      loadInDate: row.loadInDate ? String(row.loadInDate).slice(0, 10) : null,
      showDate: row.showDate ? String(row.showDate).slice(0, 10) : null,
      loadOutDate: row.loadOutDate ? String(row.loadOutDate).slice(0, 10) : null,
      color: row.color,
      boardCode: row.boardCode,
      country: row.country,
      archivedAt: row.archivedAt ? new Date(row.archivedAt).toISOString() : null,
      client: row.clientId && row.clientName ? { id: row.clientId, name: row.clientName } : null,
      venue:
        row.venueId && row.venueName
          ? { id: row.venueId, name: row.venueName, city: row.venueCity }
          : null,
      assignmentCount: assignmentMap.get(row.id) ?? 0,
      openPositions,
      requiredHeadcount,
      milestoneCount: milestoneMap.get(row.id) ?? 0,
      progress: projectProgress(row.status, row.startDate, row.endDate),
      createdAt: new Date(row.createdAt).toISOString(),
    };
  });
}

export async function listProjects(
  db: AppDatabase,
  user: AuthUser,
  filters: {
    q?: string;
    status?: string;
    priority?: string;
    type?: string;
    clientId?: string;
    archived?: "true" | "false" | "all";
    from?: string;
    to?: string;
    sort?: "startDate" | "name" | "status" | "createdAt";
    dir?: "asc" | "desc";
    page: number;
    pageSize: number;
  },
): Promise<{ items: ProjectSummary[]; page: number; pageSize: number; total: number; totalPages: number }> {
  const conditions: SQL[] = [];
  const scope = visibleProjectCondition(db, user);
  if (scope) conditions.push(scope);
  if (filters.archived === "false") conditions.push(sql`${projects.archivedAt} is null`);
  if (filters.archived === "true") conditions.push(sql`${projects.archivedAt} is not null`);
  const statuses = filters.status?.split(",").filter(Boolean) ?? [];
  if (statuses.length) conditions.push(inArray(projects.status, statuses as never));
  const priorities = filters.priority?.split(",").filter(Boolean) ?? [];
  if (priorities.length) conditions.push(inArray(projects.priority, priorities as never));
  const types = filters.type?.split(",").filter(Boolean) ?? [];
  if (types.length) conditions.push(inArray(projects.projectType, types as never));
  if (filters.clientId) conditions.push(eq(projects.clientId, filters.clientId));
  if (filters.from) conditions.push(gte(projects.endDate, filters.from));
  if (filters.to) conditions.push(lte(projects.startDate, filters.to));
  if (filters.q) {
    const term = `%${filters.q}%`;
    conditions.push(
      or(
        ilike(projects.name, term),
        ilike(projects.projectCode, term),
        ilike(clients.name, term),
        ilike(venues.name, term),
      )!,
    );
  }
  const where = conditions.length ? and(...conditions) : undefined;

  const countRows = await db
    .select({ total: count() })
    .from(projects)
    .leftJoin(clients, eq(clients.id, projects.clientId))
    .leftJoin(venues, eq(venues.id, projects.venueId))
    .where(where);
  const total = Number(countRows[0]?.total ?? 0);

  const sortColumn =
    filters.sort === "name"
      ? projects.name
      : filters.sort === "status"
        ? projects.status
        : filters.sort === "createdAt"
          ? projects.createdAt
          : projects.startDate;

  const rows = await db
    .select(baseColumns())
    .from(projects)
    .leftJoin(clients, eq(clients.id, projects.clientId))
    .leftJoin(venues, eq(venues.id, projects.venueId))
    .where(where)
    .orderBy(filters.dir === "desc" ? desc(sortColumn) : asc(sortColumn))
    .limit(filters.pageSize)
    .offset((filters.page - 1) * filters.pageSize);

  const items = await enrich(db, rows as ProjectBaseRow[]);
  return {
    items,
    page: filters.page,
    pageSize: filters.pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / filters.pageSize)),
  };
}

export async function getProjectDetail(
  db: AppDatabase,
  user: AuthUser,
  id: string,
): Promise<ProjectDetail> {
  await assertProjectAccess(db, user, id, "view");

  const [row] = await db
    .select(baseColumns())
    .from(projects)
    .leftJoin(clients, eq(clients.id, projects.clientId))
    .leftJoin(venues, eq(venues.id, projects.venueId))
    .where(eq(projects.id, id))
    .limit(1);
  if (!row) throw new NotFoundError("Project not found.");

  const summary = (await enrich(db, [row as ProjectBaseRow]))[0];

  const [milestones, staffingRows, assignments, history] = await Promise.all([
    db
      .select()
      .from(projectMilestones)
      .where(eq(projectMilestones.projectId, id))
      .orderBy(asc(projectMilestones.startAt), asc(projectMilestones.sortOrder)),
    db
      .select({
        id: projectStaffingRequirements.id,
        designationId: projectStaffingRequirements.designationId,
        requiredCount: projectStaffingRequirements.requiredCount,
        notes: projectStaffingRequirements.notes,
        designationName: designations.name,
        designationColor: designations.color,
        isManagerial: designations.isManagerial,
      })
      .from(projectStaffingRequirements)
      .innerJoin(designations, eq(designations.id, projectStaffingRequirements.designationId))
      .where(eq(projectStaffingRequirements.projectId, id)),
    selectAssignments(db, { where: eq(projectAssignments.projectId, id) }),
    listHistory(db, user, { projectId: id, page: 1, pageSize: 20 }),
  ]);

  const filledRows = await db
    .select({
      designationId: projectAssignments.designationId,
      filled: sql<number>`count(distinct ${projectAssignments.employeeId})`,
    })
    .from(projectAssignments)
    .where(and(eq(projectAssignments.projectId, id), ne(projectAssignments.status, "cancelled")))
    .groupBy(projectAssignments.designationId);
  const filledMap = new Map(filledRows.map((filled) => [filled.designationId, Number(filled.filled)]));

  const staffing: StaffingRequirement[] = staffingRows.map((requirement) => ({
    id: requirement.id,
    designationId: requirement.designationId,
    designationName: requirement.designationName,
    designationColor: requirement.designationColor,
    isManagerial: requirement.isManagerial,
    requiredCount: requirement.requiredCount,
    filledCount: filledMap.get(requirement.designationId) ?? 0,
    notes: requirement.notes,
  }));

  let canManage = user.isGlobal || row.createdById === user.id;
  if (!canManage && user.employeeId) {
    const leadership = await db
      .select({ id: projectAssignments.id })
      .from(projectAssignments)
      .innerJoin(designations, eq(designations.id, projectAssignments.designationId))
      .where(
        and(
          eq(projectAssignments.projectId, id),
          eq(projectAssignments.employeeId, user.employeeId),
          eq(designations.isManagerial, true),
        ),
      )
      .limit(1);
    canManage = leadership.length > 0;
  }

  return {
    ...summary,
    description: row.description,
    notes: row.notes,
    timezone: row.timezone,
    setupDate: row.setupDate ? String(row.setupDate).slice(0, 10) : null,
    rehearsalDate: row.rehearsalDate ? String(row.rehearsalDate).slice(0, 10) : null,
    strikeDate: row.strikeDate ? String(row.strikeDate).slice(0, 10) : null,
    updatedAt: new Date(row.updatedAt).toISOString(),
    createdById: row.createdById,
    milestones: milestones.map((milestone) => ({
      id: milestone.id,
      projectId: milestone.projectId,
      title: milestone.title,
      description: milestone.description,
      phase: milestone.phase,
      status: milestone.status,
      startAt: new Date(milestone.startAt).toISOString(),
      endAt: milestone.endAt ? new Date(milestone.endAt).toISOString() : null,
      allDay: milestone.allDay,
      sortOrder: milestone.sortOrder,
    })),
    staffingRequirements: staffing,
    assignments,
    history: history.items,
    canManage,
  };
}

async function generateProjectCode(db: AppDatabase, year: number) {
  const prefix = `PF-${year}-`;
  const rows = await db
    .select({ code: projects.projectCode })
    .from(projects)
    .where(ilike(projects.projectCode, `${prefix}%`));
  const used = new Set(rows.map((row) => row.code));
  let sequence = rows.length + 1;
  let candidate = `${prefix}${String(sequence).padStart(3, "0")}`;
  while (used.has(candidate)) {
    sequence += 1;
    candidate = `${prefix}${String(sequence).padStart(3, "0")}`;
  }
  return candidate;
}

const DEFAULT_MILESTONES: Array<{ key: "loadInDate" | "setupDate" | "rehearsalDate" | "showDate" | "strikeDate" | "loadOutDate"; title: string; phase: "load_in" | "setup" | "rehearsal" | "show" | "strike" | "load_out" }> = [
  { key: "loadInDate", title: "Load-in", phase: "load_in" },
  { key: "setupDate", title: "Setup", phase: "setup" },
  { key: "rehearsalDate", title: "Rehearsal", phase: "rehearsal" },
  { key: "showDate", title: "Show", phase: "show" },
  { key: "strikeDate", title: "Strike", phase: "strike" },
  { key: "loadOutDate", title: "Load-out", phase: "load_out" },
];

export async function createProject(
  db: AppDatabase,
  user: AuthUser,
  input: Record<string, unknown> & {
    name: string;
    startDate: string;
    endDate: string;
    staffingRequirements?: Array<{ designationId: string; requiredCount: number; notes?: string | null }>;
  },
  meta: RequestMeta = {},
): Promise<ProjectDetail> {
  if (input.startDate > input.endDate) {
    throw new ValidationError("Project end date must be on or after the start date.");
  }
  const year = Number(input.startDate.slice(0, 4));
  const code = (input.projectCode as string | undefined) ?? (await generateProjectCode(db, year));

  const createdId = await db.transaction(async (tx) => {
    const txdb = tx as unknown as AppDatabase;
    const [row] = await tx
      .insert(projects)
      .values({
        projectCode: code,
        name: input.name,
        clientId: (input.clientId as string | null) ?? null,
        venueId: (input.venueId as string | null) ?? null,
        projectType: (input.projectType as "corporate") ?? "corporate",
        status: (input.status as "tentative") ?? "tentative",
        priority: (input.priority as "medium") ?? "medium",
        description: (input.description as string | null) ?? null,
        notes: (input.notes as string | null) ?? null,
        startDate: input.startDate,
        endDate: input.endDate,
        loadInDate: (input.loadInDate as string | null) ?? null,
        setupDate: (input.setupDate as string | null) ?? null,
        rehearsalDate: (input.rehearsalDate as string | null) ?? null,
        showDate: (input.showDate as string | null) ?? null,
        strikeDate: (input.strikeDate as string | null) ?? null,
        loadOutDate: (input.loadOutDate as string | null) ?? null,
        timezone: (input.timezone as string) ?? "UTC",
        color: (input.color as string | null) ?? null,
        boardCode: ((input.boardCode as string | null) ?? null)?.toUpperCase() || null,
        country: countryName(input.country as string | null),
        createdById: user.id,
      })
      .returning({ id: projects.id });

    if (input.staffingRequirements?.length) {
      await tx.insert(projectStaffingRequirements).values(
        input.staffingRequirements.map((requirement) => ({
          projectId: row.id,
          designationId: requirement.designationId,
          requiredCount: requirement.requiredCount,
          notes: requirement.notes ?? null,
        })),
      );
    }

    const milestoneValues: Array<typeof projectMilestones.$inferInsert> = [];
    for (const definition of DEFAULT_MILESTONES) {
      const dateValue = input[definition.key] as string | null | undefined;
      if (dateValue) {
        milestoneValues.push({
          projectId: row.id,
          title: definition.title,
          phase: definition.phase,
          status: "pending",
          startAt: new Date(`${dateValue}T09:00:00`),
          endAt: new Date(`${dateValue}T18:00:00`),
          allDay: true,
        });
      }
    }
    if (milestoneValues.length) await tx.insert(projectMilestones).values(milestoneValues);

    await writeAudit(txdb, {
      actorId: user.id,
      action: "project.created",
      entityType: "project",
      entityId: row.id,
      summary: `Created project ${code} — ${input.name}.`,
      after: input,
      ...meta,
    });

    return row.id;
  });

  return getProjectDetail(db, user, createdId);
}

export async function updateProject(
  db: AppDatabase,
  user: AuthUser,
  id: string,
  patch: Record<string, unknown>,
  meta: RequestMeta = {},
): Promise<ProjectDetail> {
  await assertProjectAccess(db, user, id, "manage");
  const [current] = await db.select().from(projects).where(eq(projects.id, id)).limit(1);
  if (!current) throw new NotFoundError("Project not found.");

  const startDate = (patch.startDate as string) ?? String(current.startDate).slice(0, 10);
  const endDate = (patch.endDate as string) ?? String(current.endDate).slice(0, 10);
  if (startDate > endDate) throw new ValidationError("Project end date must be on or after the start date.");

  const staffingRequirements = patch.staffingRequirements as
    | Array<{ designationId: string; requiredCount: number; notes?: string | null }>
    | undefined;

  await db.transaction(async (tx) => {
    const txdb = tx as unknown as AppDatabase;
    await tx
      .update(projects)
      .set({
        name: (patch.name as string) ?? current.name,
        projectCode: (patch.projectCode as string) ?? current.projectCode,
        clientId: patch.clientId !== undefined ? (patch.clientId as string | null) : current.clientId,
        venueId: patch.venueId !== undefined ? (patch.venueId as string | null) : current.venueId,
        projectType: (patch.projectType as "corporate") ?? current.projectType,
        status: (patch.status as "tentative") ?? current.status,
        priority: (patch.priority as "medium") ?? current.priority,
        description: patch.description !== undefined ? (patch.description as string | null) : current.description,
        notes: patch.notes !== undefined ? (patch.notes as string | null) : current.notes,
        startDate,
        endDate,
        loadInDate: patch.loadInDate !== undefined ? (patch.loadInDate as string | null) : current.loadInDate,
        setupDate: patch.setupDate !== undefined ? (patch.setupDate as string | null) : current.setupDate,
        rehearsalDate:
          patch.rehearsalDate !== undefined ? (patch.rehearsalDate as string | null) : current.rehearsalDate,
        showDate: patch.showDate !== undefined ? (patch.showDate as string | null) : current.showDate,
        strikeDate: patch.strikeDate !== undefined ? (patch.strikeDate as string | null) : current.strikeDate,
        loadOutDate: patch.loadOutDate !== undefined ? (patch.loadOutDate as string | null) : current.loadOutDate,
        timezone: (patch.timezone as string) ?? current.timezone,
        color: patch.color !== undefined ? (patch.color as string | null) : current.color,
        boardCode:
          patch.boardCode !== undefined ? ((patch.boardCode as string | null)?.toUpperCase() || null) : current.boardCode,
        country: patch.country !== undefined ? countryName(patch.country as string | null) : current.country,
        updatedAt: new Date(),
      })
      .where(eq(projects.id, id));

    if (staffingRequirements) {
      await tx.delete(projectStaffingRequirements).where(eq(projectStaffingRequirements.projectId, id));
      if (staffingRequirements.length) {
        await tx.insert(projectStaffingRequirements).values(
          staffingRequirements.map((requirement) => ({
            projectId: id,
            designationId: requirement.designationId,
            requiredCount: requirement.requiredCount,
            notes: requirement.notes ?? null,
          })),
        );
      }
    }

    await writeAudit(txdb, {
      actorId: user.id,
      action: "project.updated",
      entityType: "project",
      entityId: id,
      summary: `Updated project ${current.projectCode}.`,
      before: current,
      after: patch,
      ...meta,
    });
  });

  // Changing where the job is, or its dates, moves the crew's trips with it.
  if (patch.country !== undefined || patch.venueId !== undefined || patch.startDate !== undefined || patch.endDate !== undefined) {
    await syncTripsForProject(db, user.id, id);
  }
  return getProjectDetail(db, user, id);
}

export async function archiveProject(db: AppDatabase, user: AuthUser, id: string, meta: RequestMeta = {}) {
  await assertProjectAccess(db, user, id, "manage");
  await db.update(projects).set({ archivedAt: new Date(), updatedAt: new Date() }).where(eq(projects.id, id));
  await writeAudit(db, {
    actorId: user.id,
    action: "project.archived",
    entityType: "project",
    entityId: id,
    summary: "Project archived.",
    ...meta,
  });
  return getProjectDetail(db, user, id);
}

export async function restoreProject(db: AppDatabase, user: AuthUser, id: string, meta: RequestMeta = {}) {
  await assertProjectAccess(db, user, id, "manage");
  await db.update(projects).set({ archivedAt: null, updatedAt: new Date() }).where(eq(projects.id, id));
  await writeAudit(db, {
    actorId: user.id,
    action: "project.restored",
    entityType: "project",
    entityId: id,
    summary: "Project restored from archive.",
    ...meta,
  });
  return getProjectDetail(db, user, id);
}

export async function deleteProject(db: AppDatabase, user: AuthUser, id: string, meta: RequestMeta = {}) {
  await assertProjectAccess(db, user, id, "manage");
  const [assignmentCount] = await db
    .select({ total: count() })
    .from(projectAssignments)
    .where(eq(projectAssignments.projectId, id));
  const [eventCount] = await db
    .select({ total: count() })
    .from(assignmentChangeEvents)
    .where(eq(assignmentChangeEvents.projectId, id));
  if (Number(assignmentCount?.total ?? 0) > 0 || Number(eventCount?.total ?? 0) > 0) {
    throw new ConflictError(
      "This project has assignment history and cannot be deleted. Archive it instead to preserve the audit trail.",
    );
  }
  await db.transaction(async (tx) => {
    await tx.delete(projectMilestones).where(eq(projectMilestones.projectId, id));
    await tx.delete(projectStaffingRequirements).where(eq(projectStaffingRequirements.projectId, id));
    await tx.delete(projects).where(eq(projects.id, id));
    await writeAudit(tx as unknown as AppDatabase, {
      actorId: user.id,
      action: "project.deleted",
      entityType: "project",
      entityId: id,
      summary: "Project deleted.",
      ...meta,
    });
  });
  return { ok: true };
}

export async function duplicateProject(
  db: AppDatabase,
  user: AuthUser,
  id: string,
  input: { name?: string; projectCode?: string; includeAssignments: boolean; shiftDays: number },
  meta: RequestMeta = {},
): Promise<{ project: ProjectDetail; skippedAssignments: number }> {
  const source = await getProjectDetail(db, user, id);
  const shift = (value: string | null) => (value ? addDaysOnly(String(value).slice(0, 10), input.shiftDays) : null);
  const year = Number(source.startDate.slice(0, 4));
  const code = input.projectCode ?? (await generateProjectCode(db, year));
  const shiftTimestamp = (value: string | null) => (value ? new Date(new Date(value).getTime() + input.shiftDays * 86_400_000) : null);

  const newId = await db.transaction(async (tx) => {
    const txdb = tx as unknown as AppDatabase;
    const [row] = await tx
      .insert(projects)
      .values({
        projectCode: code,
        name: input.name ?? `${source.name} (copy)`,
        clientId: source.client?.id ?? null,
        venueId: source.venue?.id ?? null,
        projectType: source.projectType,
        status: "planning",
        priority: source.priority,
        description: source.description,
        notes: source.notes,
        startDate: addDaysOnly(source.startDate, input.shiftDays),
        endDate: addDaysOnly(source.endDate, input.shiftDays),
        loadInDate: shift(source.loadInDate),
        setupDate: shift(source.setupDate),
        rehearsalDate: shift(source.rehearsalDate),
        showDate: shift(source.showDate),
        strikeDate: shift(source.strikeDate),
        loadOutDate: shift(source.loadOutDate),
        timezone: source.timezone,
        color: source.color,
        boardCode: source.boardCode,
        country: source.country,
        createdById: user.id,
      })
      .returning({ id: projects.id });

    if (source.milestones.length) {
      await tx.insert(projectMilestones).values(
        source.milestones.map((milestone) => ({
          projectId: row.id,
          title: milestone.title,
          description: milestone.description,
          phase: milestone.phase as "custom",
          status: "pending" as const,
          startAt: shiftTimestamp(milestone.startAt)!,
          endAt: shiftTimestamp(milestone.endAt),
          allDay: milestone.allDay,
          sortOrder: milestone.sortOrder,
        })),
      );
    }

    if (source.staffingRequirements.length) {
      await tx.insert(projectStaffingRequirements).values(
        source.staffingRequirements.map((requirement) => ({
          projectId: row.id,
          designationId: requirement.designationId,
          requiredCount: requirement.requiredCount,
          notes: requirement.notes,
        })),
      );
    }

    await writeAudit(txdb, {
      actorId: user.id,
      action: "project.duplicated",
      entityType: "project",
      entityId: row.id,
      summary: `Duplicated ${source.projectCode} into ${code}.`,
      after: { sourceId: id, includeAssignments: input.includeAssignments, shiftDays: input.shiftDays },
      ...meta,
    });

    return row.id;
  });

  let skippedAssignments = 0;
  if (input.includeAssignments) {
    const { createAssignment } = await import("@/server/services/assignments");
    for (const assignment of source.assignments.filter((item) => item.status !== "cancelled")) {
      try {
        await createAssignment(db, user, {
          projectId: newId,
          employeeId: assignment.employeeId,
          designationId: assignment.designationId,
          startDate: addDaysOnly(assignment.startDate, input.shiftDays),
          endDate: addDaysOnly(assignment.endDate, input.shiftDays),
          status: "planned",
          isLead: assignment.isLead,
          notes: assignment.notes,
          reason: `Carried over from ${source.projectCode}`,
        });
      } catch {
        skippedAssignments += 1;
      }
    }
  }

  return { project: await getProjectDetail(db, user, newId), skippedAssignments };
}
