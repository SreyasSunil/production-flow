import { and, asc, count, eq, gte, inArray, lte, ne, or, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import type { AuthUser } from "@/lib/auth";
import {
  designations,
  employees,
  projectAssignments,
  projectStaffingRequirements,
  projects,
  savedCalendarViews,
} from "@/server/db/schema";
import { visibleProjectCondition } from "@/server/authz";
import { crewScopeCondition } from "@/server/scope";
import { selectAssignments } from "@/server/repository";
import { listAvailability } from "@/server/services/employees";
import { PROJECT_STATUS_META } from "@/lib/constants";
import type { CalendarAssignment, CalendarPayload, CalendarPerson, CalendarProject, Conflict } from "@/lib/types";
import { addDaysOnly, daysInclusive } from "@/lib/dates";

function splitList(value?: string) {
  return value ? value.split(",").map((item) => item.trim()).filter(Boolean) : [];
}

/** Lightweight in-memory overlap detection for a calendar window. */
function computeConflicts(
  assignments: CalendarAssignment[],
  availability: Array<{ employeeId: string; startDate: string; endDate: string; type: string; reason: string | null }>,
) {
  const byAssignment: Record<string, Conflict[]> = {};
  const byEmployee: Record<string, Conflict[]> = {};

  const grouped = new Map<string, CalendarAssignment[]>();
  for (const assignment of assignments) {
    const bucket = grouped.get(assignment.employeeId) ?? [];
    bucket.push(assignment);
    grouped.set(assignment.employeeId, bucket);
  }

  for (const [employeeId, list] of grouped) {
    list.sort((a, b) => a.startDate.localeCompare(b.startDate));
    for (let i = 0; i < list.length; i++) {
      const current = list[i];
      for (let j = i + 1; j < list.length; j++) {
        const other = list[j];
        if (other.startDate > current.endDate) break;
        // Half-open comparison: overlap if other starts on/before current end.
        const message = `Double-booked with ${other.projectName} (${other.startDate} → ${other.endDate}).`;
        byAssignment[current.id] = byAssignment[current.id] ?? [];
        byAssignment[current.id].push({
          type: "overlap",
          severity: "error",
          message,
          assignmentId: other.id,
          projectId: other.projectId,
          projectName: other.projectName,
          startDate: other.startDate,
          endDate: other.endDate,
        });
        byAssignment[other.id] = byAssignment[other.id] ?? [];
        byAssignment[other.id].push({
          type: "overlap",
          severity: "error",
          message: `Double-booked with ${current.projectName} (${current.startDate} → ${current.endDate}).`,
          assignmentId: current.id,
          projectId: current.projectId,
          projectName: current.projectName,
          startDate: current.startDate,
          endDate: current.endDate,
        });
      }
    }

    const leave = availability.filter(
      (block) => block.employeeId === employeeId && (block.type === "leave" || block.type === "unavailable"),
    );
    for (const assignment of list) {
      for (const block of leave) {
        if (assignment.startDate <= block.endDate && block.startDate <= assignment.endDate) {
          byAssignment[assignment.id] = byAssignment[assignment.id] ?? [];
          byAssignment[assignment.id].push({
            type: "availability",
            severity: "error",
            message: `Overlaps approved ${block.type} (${block.startDate} → ${block.endDate}).`,
            availabilityId: undefined,
            startDate: block.startDate,
            endDate: block.endDate,
          });
        }
      }
    }

    const employeeConflicts = Object.entries(byAssignment)
      .filter(([assignmentId]) => list.some((item) => item.id === assignmentId))
      .flatMap(([, conflicts]) => conflicts);
    if (employeeConflicts.length) byEmployee[employeeId] = employeeConflicts;
  }

  return { byAssignment, byEmployee };
}

export async function getCalendar(
  db: AppDatabase,
  user: AuthUser,
  query: {
    from: string;
    to: string;
    view: string;
    statuses?: string;
    projectIds?: string;
    employeeIds?: string;
    designationIds?: string;
    departmentIds?: string;
    includeArchived?: boolean;
  },
): Promise<CalendarPayload> {
  const padFrom = addDaysOnly(query.from, -7);
  const padTo = addDaysOnly(query.to, 7);
  const statuses = splitList(query.statuses);
  const projectIds = splitList(query.projectIds);
  const employeeIds = splitList(query.employeeIds);
  const designationIds = splitList(query.designationIds);
  const departmentIds = splitList(query.departmentIds);

  const projectConditions: SQL[] = [
    gte(projects.endDate, query.from),
    lte(projects.startDate, query.to),
  ];
  if (!query.includeArchived) projectConditions.push(sql`${projects.archivedAt} is null`);
  if (statuses.length) projectConditions.push(inArray(projects.status, statuses as never));
  if (projectIds.length) projectConditions.push(inArray(projects.id, projectIds));
  const scope = visibleProjectCondition(db, user);
  if (scope) projectConditions.push(scope);

  const projectRows = await db
    .select({
      id: projects.id,
      projectCode: projects.projectCode,
      name: projects.name,
      status: projects.status,
      priority: projects.priority,
      startDate: projects.startDate,
      endDate: projects.endDate,
      color: projects.color,
      archivedAt: projects.archivedAt,
    })
    .from(projects)
    .where(and(...projectConditions))
    .orderBy(projects.startDate);

  const projectIdSet = projectRows.map((row) => row.id);

  const assignmentConditions: SQL[] = [
    gte(projectAssignments.endDate, query.from),
    lte(projectAssignments.startDate, query.to),
    ne(projectAssignments.status, "cancelled"),
  ];
  if (projectIdSet.length) assignmentConditions.push(inArray(projectAssignments.projectId, projectIdSet));
  else assignmentConditions.push(sql`1 = 0`);
  if (employeeIds.length) assignmentConditions.push(inArray(projectAssignments.employeeId, employeeIds));
  if (designationIds.length) assignmentConditions.push(inArray(projectAssignments.designationId, designationIds));
  // Bookings of crew outside this login's departments/branches are left out entirely.
  const crewScope = crewScopeCondition(user);
  if (crewScope) {
    assignmentConditions.push(
      inArray(projectAssignments.employeeId, db.select({ id: employees.id }).from(employees).where(crewScope)),
    );
  }
  if (departmentIds.length) {
    assignmentConditions.push(
      sql`${projectAssignments.employeeId} in (select id from employees where department_id in (${sql.join(
        departmentIds.map((id) => sql`${id}`),
        sql`, `,
      )}))`,
    );
  }

  const assignmentRows = await selectAssignments(db, { where: and(...assignmentConditions) });

  const assignments: CalendarAssignment[] = assignmentRows.map((row) => ({
    id: row.id,
    projectId: row.projectId,
    projectName: row.projectName,
    projectCode: row.projectCode,
    projectStatus: row.projectStatus,
    projectColor: row.projectColor,
    employeeId: row.employeeId,
    employeeName: row.employeeName,
    employeeColor: row.employeeColor,
    designationId: row.designationId,
    designationName: row.designationName,
    designationColor: row.designationColor,
    startDate: row.startDate,
    endDate: row.endDate,
    status: row.status,
    isLead: row.isLead,
  }));

  const availability = await listAvailability(db, { from: padFrom, to: padTo }, user);
  const filteredAvailability = employeeIds.length
    ? availability.filter((item) => employeeIds.includes(item.employeeId))
    : availability;

  // Everyone in the crew, including people with no allocation yet,
  // so the calendar shows an empty lane instead of hiding them.
  // Inactive people are hidden, unless they still hold a booking in this range
  // (older data) — otherwise that booking would silently disappear from view.
  const bookedIds = [...new Set(assignments.map((assignment) => assignment.employeeId))];
  const peopleConditions: SQL[] = [
    bookedIds.length
      ? or(ne(employees.status, "inactive"), inArray(employees.id, bookedIds))!
      : ne(employees.status, "inactive"),
  ];
  if (crewScope) peopleConditions.push(crewScope);
  if (employeeIds.length) peopleConditions.push(inArray(employees.id, employeeIds));
  if (designationIds.length) peopleConditions.push(inArray(employees.designationId, designationIds));
  if (departmentIds.length) peopleConditions.push(inArray(employees.departmentId, departmentIds));

  const peopleRows = await db
    .select({
      id: employees.id,
      firstName: employees.firstName,
      lastName: employees.lastName,
      color: employees.avatarColor,
      designationId: employees.designationId,
      designationName: designations.name,
    })
    .from(employees)
    .innerJoin(designations, eq(designations.id, employees.designationId))
    .where(and(...peopleConditions))
    .orderBy(asc(employees.firstName), asc(employees.lastName));

  const teamPeople: CalendarPerson[] = peopleRows.map((row) => ({
    id: row.id,
    name: `${row.firstName} ${row.lastName}`,
    color: row.color,
    designationId: row.designationId,
    designationName: row.designationName,
  }));

  const projectMap = new Map(projectRows.map((row) => [row.id, row]));
  const rolesByProject = new Map<string, Set<string>>();
  const assignmentCountByProject = new Map<string, number>();
  for (const assignment of assignments) {
    const roles = rolesByProject.get(assignment.projectId) ?? new Set<string>();
    roles.add(assignment.designationName);
    rolesByProject.set(assignment.projectId, roles);
    assignmentCountByProject.set(
      assignment.projectId,
      (assignmentCountByProject.get(assignment.projectId) ?? 0) + 1,
    );
  }

  const calendarProjects: CalendarProject[] = projectRows.map((row) => ({
    id: row.id,
    projectCode: row.projectCode,
    name: row.name,
    status: row.status,
    priority: row.priority,
    startDate: String(row.startDate).slice(0, 10),
    endDate: String(row.endDate).slice(0, 10),
    color: row.color,
    clientName: null,
    venueName: null,
    assignmentCount: assignmentCountByProject.get(row.id) ?? 0,
    roles: [...(rolesByProject.get(row.id) ?? [])].slice(0, 6),
  }));

  const { byAssignment, byEmployee } = computeConflicts(assignments, filteredAvailability);

  // Staffing gaps for the visible projects.
  let gaps = 0;
  if (projectIdSet.length) {
    const [requirements, filled] = await Promise.all([
      db
        .select({
          projectId: projectStaffingRequirements.projectId,
          designationId: projectStaffingRequirements.designationId,
          requiredCount: projectStaffingRequirements.requiredCount,
        })
        .from(projectStaffingRequirements)
        .where(inArray(projectStaffingRequirements.projectId, projectIdSet)),
      db
        .select({
          projectId: projectAssignments.projectId,
          designationId: projectAssignments.designationId,
          filled: sql<number>`count(distinct ${projectAssignments.employeeId})`,
        })
        .from(projectAssignments)
        .where(
          and(
            inArray(projectAssignments.projectId, projectIdSet),
            ne(projectAssignments.status, "cancelled"),
          ),
        )
        .groupBy(projectAssignments.projectId, projectAssignments.designationId),
    ]);
    const filledMap = new Map(filled.map((row) => [`${row.projectId}:${row.designationId}`, Number(row.filled)]));
    for (const requirement of requirements) {
      const current = filledMap.get(`${requirement.projectId}:${requirement.designationId}`) ?? 0;
      gaps += Math.max(0, requirement.requiredCount - current);
    }
  }

  const savedViews = await db
    .select()
    .from(savedCalendarViews)
    .where(eq(savedCalendarViews.userId, user.id))
    .orderBy(savedCalendarViews.createdAt);

  const people = new Set(assignments.map((assignment) => assignment.employeeId));

  return {
    from: query.from,
    to: query.to,
    projects: calendarProjects,
    people: teamPeople,
    assignments,
    availability: filteredAvailability,
    conflicts: byAssignment,
    employeeConflicts: byEmployee,
    stats: {
      activeProjects: calendarProjects.length,
      assignments: assignments.length,
      peopleBooked: people.size,
      conflicts: Object.keys(byAssignment).length,
      gaps,
    },
    savedViews: savedViews.map((view) => ({
      id: view.id,
      name: view.name,
      config: view.config as Record<string, unknown>,
      isDefault: view.isDefault,
      isShared: view.isShared,
      userId: view.userId,
    })),
  };
}

export async function conflictInputForRange(db: AppDatabase, from: string, to: string) {
  const rows = await db
    .select({
      employeeId: projectAssignments.employeeId,
      total: count(),
    })
    .from(projectAssignments)
    .where(
      and(
        ne(projectAssignments.status, "cancelled"),
        gte(projectAssignments.endDate, from),
        lte(projectAssignments.startDate, to),
      ),
    )
    .groupBy(projectAssignments.employeeId);
  return rows;
}

export function calendarWindowDays(from: string, to: string) {
  return daysInclusive(from, to);
}

export function projectColor(project: { color: string | null; status: keyof typeof PROJECT_STATUS_META }) {
  return project.color ?? PROJECT_STATUS_META[project.status]?.hex ?? "#6366f1";
}
