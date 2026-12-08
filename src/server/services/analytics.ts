import { and, asc, count, desc, eq, gte, inArray, lte, ne, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import type { AuthUser } from "@/lib/auth";
import {
  assignmentChangeEvents,
  departments,
  designations,
  employees,
  projectAssignments,
  projectStaffingRequirements,
  projects,
} from "@/server/db/schema";
import { visibleProjectCondition } from "@/server/authz";
import { listProjects } from "@/server/services/projects";
import { listHistory } from "@/server/services/history";
import { addDaysOnly, daysInclusive, todayDateOnly, formatDate } from "@/lib/dates";
import type { AnalyticsPayload, OverviewStats } from "@/lib/types";
import type { ProjectStatus } from "@/lib/constants";

const ACTIVE_STATUSES: ProjectStatus[] = ["live", "in_production", "in_preparation", "planning", "confirmed"];

type GapRow = {
  projectId: string;
  projectName: string;
  projectCode: string;
  designationName: string;
  required: number;
  filled: number;
};

async function gapsForProjects(db: AppDatabase, projectIds: string[]): Promise<GapRow[]> {
  if (!projectIds.length) return [];
  const [requirements, filled] = await Promise.all([
    db
      .select({
        projectId: projectStaffingRequirements.projectId,
        designationId: projectStaffingRequirements.designationId,
        required: projectStaffingRequirements.requiredCount,
        projectName: projects.name,
        projectCode: projects.projectCode,
        designationName: designations.name,
      })
      .from(projectStaffingRequirements)
      .innerJoin(projects, eq(projects.id, projectStaffingRequirements.projectId))
      .innerJoin(designations, eq(designations.id, projectStaffingRequirements.designationId))
      .where(inArray(projectStaffingRequirements.projectId, projectIds)),
    db
      .select({
        projectId: projectAssignments.projectId,
        designationId: projectAssignments.designationId,
        filled: sql<number>`count(distinct ${projectAssignments.employeeId})`,
      })
      .from(projectAssignments)
      .where(
        and(
          inArray(projectAssignments.projectId, projectIds),
          ne(projectAssignments.status, "cancelled"),
        ),
      )
      .groupBy(projectAssignments.projectId, projectAssignments.designationId),
  ]);
  const filledMap = new Map(filled.map((row) => [`${row.projectId}:${row.designationId}`, Number(row.filled)]));
  const gaps: GapRow[] = [];
  for (const requirement of requirements) {
    const filledCount = filledMap.get(`${requirement.projectId}:${requirement.designationId}`) ?? 0;
    if (filledCount < requirement.required) {
      gaps.push({
        projectId: requirement.projectId,
        projectName: requirement.projectName,
        projectCode: requirement.projectCode,
        designationName: requirement.designationName,
        required: requirement.required,
        filled: filledCount,
      });
    }
  }
  return gaps.sort((a, b) => b.required - b.filled - (a.required - a.filled));
}

type OverlapRow = {
  assignment_id: string;
  other_assignment_id: string;
  employee_name: string;
  project_name: string;
  other_project_name: string;
  start_date: string;
  end_date: string;
};

async function overlapRows(
  db: AppDatabase,
  from: string,
  to: string,
  projectIds?: string[] | null,
): Promise<OverlapRow[]> {
  const projectFilter = projectIds?.length
    ? sql` and a.project_id in (${sql.join(projectIds.map((id) => sql`${id}`), sql`, `)})`
    : sql``;
  const result = await db.execute<OverlapRow>(sql`
    select
      a.id as assignment_id,
      b.id as other_assignment_id,
      (e.first_name || ' ' || e.last_name) as employee_name,
      p.name as project_name,
      op.name as other_project_name,
      a.start_date::text as start_date,
      a.end_date::text as end_date
    from project_assignments a
    join project_assignments b
      on a.employee_id = b.employee_id
      and a.id < b.id
      and a.start_date <= b.end_date
      and b.start_date <= a.end_date
      and b.status <> 'cancelled'
    join employees e on e.id = a.employee_id
    join projects p on p.id = a.project_id
    join projects op on op.id = b.project_id
    where a.status <> 'cancelled'
      and a.end_date >= ${from}
      and a.start_date <= ${to}
      ${projectFilter}
    order by a.start_date asc
    limit 25
  `);
  return result.rows as OverlapRow[];
}

export async function getOverview(db: AppDatabase, user: AuthUser): Promise<OverviewStats> {
  const today = todayDateOnly();
  const horizon = addDaysOnly(today, 30);
  const monthAgo = addDaysOnly(today, -30);

  const scope = visibleProjectCondition(db, user);

  const projectRows = await db
    .select({
      id: projects.id,
      name: projects.name,
      status: projects.status,
      startDate: projects.startDate,
      endDate: projects.endDate,
      archivedAt: projects.archivedAt,
    })
    .from(projects)
    .where(scope ? and(sql`${projects.archivedAt} is null`, scope) : sql`${projects.archivedAt} is null`);

  const statusCounts = new Map<string, number>();
  for (const row of projectRows) {
    statusCounts.set(row.status, (statusCounts.get(row.status) ?? 0) + 1);
  }

  const employeeRows = await db
    .select({ id: employees.id, status: employees.status })
    .from(employees);
  const activeEmployeeIds = employeeRows.filter((row) => row.status === "active").map((row) => row.id);

  const todaysAssignments = activeEmployeeIds.length
    ? await db
        .select({
          employeeId: projectAssignments.employeeId,
          projectId: projectAssignments.projectId,
          projectName: projects.name,
          startDate: projectAssignments.startDate,
          endDate: projectAssignments.endDate,
        })
        .from(projectAssignments)
        .innerJoin(projects, eq(projects.id, projectAssignments.projectId))
        .where(
          and(
            inArray(projectAssignments.employeeId, activeEmployeeIds),
            ne(projectAssignments.status, "cancelled"),
            lte(projectAssignments.startDate, today),
            gte(projectAssignments.endDate, today),
          ),
        )
    : [];
  const bookedIds = new Set(todaysAssignments.map((row) => row.employeeId));

  const activeProjectIds = projectRows
    .filter((row) => ACTIVE_STATUSES.includes(row.status))
    .map((row) => row.id);
  const gapRows = await gapsForProjects(db, activeProjectIds);
  const openPositions = gapRows.reduce((sum, gap) => sum + (gap.required - gap.filled), 0);

  const overlaps = await overlapRows(db, today, addDaysOnly(today, 14));

  const statusBreakdown = [...statusCounts.entries()].map(([status, count]) => ({
    status: status as ProjectStatus,
    count,
  }));

  const roleAllocationRows = activeEmployeeIds.length
    ? await db
        .select({
          name: designations.name,
          color: designations.color,
          total: count(),
        })
        .from(projectAssignments)
        .innerJoin(designations, eq(designations.id, projectAssignments.designationId))
        .where(
          and(
            ne(projectAssignments.status, "cancelled"),
            lte(projectAssignments.startDate, horizon),
            gte(projectAssignments.endDate, today),
          ),
        )
        .groupBy(designations.name, designations.color)
        .orderBy(desc(count()))
    : [];

  const workloadAssignments = activeEmployeeIds.length
    ? await db
        .select({
          employeeId: projectAssignments.employeeId,
          firstName: employees.firstName,
          lastName: employees.lastName,
          color: employees.avatarColor,
          designationName: designations.name,
          startDate: projectAssignments.startDate,
          endDate: projectAssignments.endDate,
          status: projectAssignments.status,
        })
        .from(projectAssignments)
        .innerJoin(employees, eq(employees.id, projectAssignments.employeeId))
        .innerJoin(designations, eq(designations.id, projectAssignments.designationId))
        .where(
          and(
            inArray(projectAssignments.employeeId, activeEmployeeIds),
            ne(projectAssignments.status, "cancelled"),
            lte(projectAssignments.startDate, horizon),
            gte(projectAssignments.endDate, today),
          ),
        )
    : [];

  const workloadMap = new Map<
    string,
    { employeeId: string; name: string; color: string; designationName: string; assignedDays: number }
  >();
  for (const assignment of workloadAssignments) {
    const start = String(assignment.startDate).slice(0, 10) < today ? today : String(assignment.startDate).slice(0, 10);
    const end = String(assignment.endDate).slice(0, 10) > horizon ? horizon : String(assignment.endDate).slice(0, 10);
    const days = start <= end ? daysInclusive(start, end) : 0;
    const entry = workloadMap.get(assignment.employeeId) ?? {
      employeeId: assignment.employeeId,
      name: `${assignment.firstName} ${assignment.lastName}`,
      color: assignment.color,
      designationName: assignment.designationName,
      assignedDays: 0,
    };
    entry.assignedDays += days;
    workloadMap.set(assignment.employeeId, entry);
  }
  const workload = [...workloadMap.values()]
    .map((entry) => ({
      ...entry,
      utilization: Math.min(200, Math.round((entry.assignedDays / 30) * 100)),
    }))
    .sort((a, b) => b.utilization - a.utilization)
    .slice(0, 10);

  const projectVolumeRows = await db
    .select({ startDate: projects.startDate, id: projects.id })
    .from(projects)
    .where(
      and(
        gte(projects.startDate, addDaysOnly(today, -180)),
        lte(projects.startDate, addDaysOnly(today, 180)),
        sql`${projects.archivedAt} is null`,
        ...(scope ? [scope] : []),
      ),
    );
  const assignmentVolumeRows = await db
    .select({ startDate: projectAssignments.startDate })
    .from(projectAssignments)
    .innerJoin(projects, eq(projects.id, projectAssignments.projectId))
    .where(
      and(
        gte(projectAssignments.startDate, addDaysOnly(today, -180)),
        lte(projectAssignments.startDate, addDaysOnly(today, 180)),
        ne(projectAssignments.status, "cancelled"),
        ...(scope ? [scope] : []),
      ),
    );

  const months: string[] = [];
  for (let offset = -5; offset <= 3; offset += 1) {
    const base = new Date();
    const target = new Date(base.getFullYear(), base.getMonth() + offset, 1, 12);
    months.push(`${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, "0")}`);
  }
  const projectVolume = new Map<string, number>();
  for (const row of projectVolumeRows) {
    const key = String(row.startDate).slice(0, 7);
    projectVolume.set(key, (projectVolume.get(key) ?? 0) + 1);
  }
  const assignmentVolume = new Map<string, number>();
  for (const row of assignmentVolumeRows) {
    const key = String(row.startDate).slice(0, 7);
    assignmentVolume.set(key, (assignmentVolume.get(key) ?? 0) + 1);
  }
  const monthlyVolume = months.map((month) => ({
    month,
    projects: projectVolume.get(month) ?? 0,
    assignments: assignmentVolume.get(month) ?? 0,
  }));

  const [upcoming, live] = await Promise.all([
    listProjects(db, user, {
      archived: "false",
      from: today,
      sort: "startDate",
      dir: "asc",
      page: 1,
      pageSize: 5,
      status: "tentative,confirmed,planning,in_preparation",
    }),
    listProjects(db, user, {
      archived: "false",
      sort: "startDate",
      dir: "asc",
      page: 1,
      pageSize: 4,
      status: "live,in_production",
    }),
  ]);

  const recentChanges = await listHistory(db, user, { page: 1, pageSize: 8 });

  const changeVolumeRows = await db
    .select({
      day: sql<string>`to_char(${assignmentChangeEvents.changedAt}, 'YYYY-MM-DD')`,
      total: count(),
    })
    .from(assignmentChangeEvents)
    .where(gte(assignmentChangeEvents.changedAt, new Date(`${addDaysOnly(today, -13)}T00:00:00`)))
    .groupBy(sql`to_char(${assignmentChangeEvents.changedAt}, 'YYYY-MM-DD')`);
  const changeVolumeMap = new Map(changeVolumeRows.map((row) => [row.day, Number(row.total)]));
  const changeVolume = Array.from({ length: 14 }, (_, index) => {
    const day = addDaysOnly(today, -13 + index);
    return { date: day, count: changeVolumeMap.get(day) ?? 0 };
  });

  const totalProjects = projectRows.length;
  const completedProjects = statusCounts.get("completed") ?? 0;
  const onHoldProjects = statusCounts.get("on_hold") ?? 0;
  const upcomingProjects = projectRows.filter(
    (row) => String(row.startDate).slice(0, 10) > today && ["tentative", "confirmed", "planning"].includes(row.status),
  ).length;
  const activeProjects = projectRows.filter((row) => ["live", "in_production", "in_preparation"].includes(row.status)).length;

  return {
    kpis: {
      totalProjects,
      activeProjects,
      upcomingProjects,
      completedProjects,
      onHoldProjects,
      totalPeople: employeeRows.length,
      availablePeople: employeeRows.filter((row) => row.status === "active").length - bookedIds.size,
      bookedToday: bookedIds.size,
      conflicts: overlaps.length,
      openPositions,
    },
    statusBreakdown,
    roleAllocation: roleAllocationRows.map((row) => ({
      designationName: row.name,
      color: row.color,
      count: Number(row.total),
    })),
    workload,
    monthlyVolume,
    upcoming: upcoming.items,
    liveProjects: live.items,
    conflicts: overlaps.map((row) => ({
      assignmentId: row.assignment_id,
      employeeName: row.employee_name,
      projectName: row.project_name,
      message: `Overlaps ${row.other_project_name} (${formatDate(row.start_date)} → ${formatDate(row.end_date)}).`,
      startDate: row.start_date,
      endDate: row.end_date,
    })),
    gaps: gapRows.slice(0, 8).map((gap) => ({
      projectId: gap.projectId,
      projectName: gap.projectName,
      projectCode: gap.projectCode,
      designationName: gap.designationName,
      required: gap.required,
      filled: gap.filled,
    })),
    recentChanges: recentChanges.items,
    changeVolume,
  };
}

export async function getAnalytics(
  db: AppDatabase,
  user: AuthUser,
  range: { from: string; to: string },
): Promise<AnalyticsPayload> {
  const { from, to } = range;
  const scope = visibleProjectCondition(db, user);
  const conditions: SQL[] = [gte(projects.endDate, from), lte(projects.startDate, to), sql`${projects.archivedAt} is null`];
  if (scope) conditions.push(scope);

  const [projectRows, employeeRows] = await Promise.all([
    db
      .select({
        id: projects.id,
        status: projects.status,
        startDate: projects.startDate,
        endDate: projects.endDate,
      })
      .from(projects)
      .where(and(...conditions)),
    db.select({ id: employees.id, firstName: employees.firstName, lastName: employees.lastName, color: employees.avatarColor, status: employees.status, designationName: designations.name, designationId: employees.designationId, departmentId: employees.departmentId }).from(employees).innerJoin(designations, eq(designations.id, employees.designationId)),
  ]);

  const assignmentConditions: SQL[] = [
    ne(projectAssignments.status, "cancelled"),
    gte(projectAssignments.endDate, from),
    lte(projectAssignments.startDate, to),
  ];
  if (scope) assignmentConditions.push(scope);

  const assignmentRows = await db
    .select({
      id: projectAssignments.id,
      projectId: projectAssignments.projectId,
      employeeId: projectAssignments.employeeId,
      designationId: projectAssignments.designationId,
      startDate: projectAssignments.startDate,
      endDate: projectAssignments.endDate,
    })
    .from(projectAssignments)
    .innerJoin(projects, eq(projects.id, projectAssignments.projectId))
    .where(and(...assignmentConditions));

  const assignmentProjectIds = [...new Set(assignmentRows.map((row) => row.projectId))];
  const gaps = await gapsForProjects(db, projectRows.map((row) => row.id));
  const overlaps = await overlapRows(db, from, to, assignmentProjectIds);

  const statusMap = new Map<string, number>();
  for (const row of projectRows) statusMap.set(row.status, (statusMap.get(row.status) ?? 0) + 1);

  // One bucket per calendar month inside the selected window (capped to the last 24).
  const activeMonths = monthsInRange(from, to).slice(-24);
  const firstMonthStart = `${activeMonths[0]}-01`;
  const monthScope = (extra: SQL[]) => and(...extra, sql`${projects.archivedAt} is null`, ...(scope ? [scope] : []));

  const monthlyRows = await db
    .select({ month: sql<string>`to_char(${projects.startDate}, 'YYYY-MM')`, total: count() })
    .from(projects)
    .where(monthScope([gte(projects.startDate, firstMonthStart), lte(projects.startDate, to)]))
    .groupBy(sql`to_char(${projects.startDate}, 'YYYY-MM')`);
  const monthlyCompletedRows = await db
    .select({ month: sql<string>`to_char(${projects.endDate}, 'YYYY-MM')`, total: count() })
    .from(projects)
    .where(
      monthScope([eq(projects.status, "completed"), gte(projects.endDate, firstMonthStart), lte(projects.endDate, to)]),
    )
    .groupBy(sql`to_char(${projects.endDate}, 'YYYY-MM')`);
  const monthlyAssignmentRows = await db
    .select({ month: sql<string>`to_char(${projectAssignments.startDate}, 'YYYY-MM')`, total: count() })
    .from(projectAssignments)
    .innerJoin(projects, eq(projects.id, projectAssignments.projectId))
    .where(
      monthScope([
        ne(projectAssignments.status, "cancelled"),
        gte(projectAssignments.startDate, firstMonthStart),
        lte(projectAssignments.startDate, to),
      ]),
    )
    .groupBy(sql`to_char(${projectAssignments.startDate}, 'YYYY-MM')`);

  const projectMonthMap = new Map(monthlyRows.map((row) => [row.month, Number(row.total)]));
  const completedMonthMap = new Map(monthlyCompletedRows.map((row) => [row.month, Number(row.total)]));
  const assignmentMonthMap = new Map(monthlyAssignmentRows.map((row) => [row.month, Number(row.total)]));
  const monthlyVolume = activeMonths.map((month) => ({
    month,
    projects: projectMonthMap.get(month) ?? 0,
    assignments: assignmentMonthMap.get(month) ?? 0,
    completed: completedMonthMap.get(month) ?? 0,
  }));

  const designationMap = new Map<string, { name: string; color: string; count: number; people: Set<string> }>();
  const designationColors = new Map((await db.select({ id: designations.id, color: designations.color }).from(designations)).map((row) => [row.id, row.color]));
  const designationNames = new Map((await db.select({ id: designations.id, name: designations.name }).from(designations)).map((row) => [row.id, row.name]));
  for (const row of assignmentRows) {
    const key = row.designationId;
    const entry = designationMap.get(key) ?? {
      name: designationNames.get(key) ?? "Unassigned",
      color: designationColors.get(key) ?? "#64748b",
      count: 0,
      people: new Set<string>(),
    };
    entry.count += 1;
    entry.people.add(row.employeeId);
    designationMap.set(key, entry);
  }

  const departmentRows = await db.select({ id: departments.id, name: departments.name, color: departments.color }).from(departments);
  const departmentMap = new Map(departmentRows.map((row) => [row.id, row]));
  const departmentEmployeeMap = new Map(employeeRows.map((row) => [row.id, row.departmentId]));
  const departmentAllocationMap = new Map<string, { name: string; color: string; count: number }>();
  for (const row of assignmentRows) {
    const departmentId = departmentEmployeeMap.get(row.employeeId);
    if (!departmentId) continue;
    const department = departmentMap.get(departmentId);
    if (!department) continue;
    const entry = departmentAllocationMap.get(departmentId) ?? {
      name: department.name,
      color: department.color,
      count: 0,
    };
    entry.count += 1;
    departmentAllocationMap.set(departmentId, entry);
  }

  const rangeDays = Math.max(1, daysInclusive(from, to));
  const utilisationMap = new Map<string, { assignedDays: number }>();
  for (const row of assignmentRows) {
    const start = String(row.startDate).slice(0, 10) < from ? from : String(row.startDate).slice(0, 10);
    const end = String(row.endDate).slice(0, 10) > to ? to : String(row.endDate).slice(0, 10);
    if (start > end) continue;
    const entry = utilisationMap.get(row.employeeId) ?? { assignedDays: 0 };
    entry.assignedDays += daysInclusive(start, end);
    utilisationMap.set(row.employeeId, entry);
  }
  const utilisation = employeeRows
    .filter((row) => row.status === "active")
    .map((row) => {
      const assignedDays = utilisationMap.get(row.id)?.assignedDays ?? 0;
      return {
        employeeId: row.id,
        name: `${row.firstName} ${row.lastName}`,
        color: row.color,
        designationName: row.designationName,
        assignedDays,
        capacityDays: rangeDays,
        utilisation: Math.min(200, Math.round((assignedDays / rangeDays) * 100)),
      };
    })
    .sort((a, b) => b.utilisation - a.utilisation);

  const changeConditions: SQL[] = [
    gte(assignmentChangeEvents.changedAt, new Date(`${from}T00:00:00`)),
    lte(assignmentChangeEvents.changedAt, new Date(`${to}T23:59:59`)),
  ];
  const changeRows = await db
    .select({
      day: sql<string>`to_char(${assignmentChangeEvents.changedAt}, 'YYYY-MM-DD')`,
      total: count(),
    })
    .from(assignmentChangeEvents)
    .where(and(...changeConditions))
    .groupBy(sql`to_char(${assignmentChangeEvents.changedAt}, 'YYYY-MM-DD')`);

  const changeBreakdownRows = await db
    .select({ changeType: assignmentChangeEvents.changeType, total: count() })
    .from(assignmentChangeEvents)
    .where(and(...changeConditions))
    .groupBy(assignmentChangeEvents.changeType);

  const topProjectRows = await db
    .select({
      projectId: projectAssignments.projectId,
      name: projects.name,
      code: projects.projectCode,
      headcount: sql<number>`count(distinct ${projectAssignments.employeeId})`,
      assignmentDays: sql<number>`sum((${projectAssignments.endDate} - ${projectAssignments.startDate}) + 1)`,
    })
    .from(projectAssignments)
    .innerJoin(projects, eq(projects.id, projectAssignments.projectId))
    .where(and(...assignmentConditions))
    .groupBy(projectAssignments.projectId, projects.name, projects.projectCode)
    .orderBy(desc(sql`count(distinct ${projectAssignments.employeeId})`))
    .limit(6);

  const people = new Set(assignmentRows.map((row) => row.employeeId));
  const totalUtilisation = utilisation.filter((row) => row.assignedDays > 0);
  const avgUtilisation = totalUtilisation.length
    ? Math.round(totalUtilisation.reduce((sum, row) => sum + row.utilisation, 0) / totalUtilisation.length)
    : 0;

  return {
    range: { from, to },
    kpis: {
      projects: projectRows.length,
      assignments: assignmentRows.length,
      people: people.size,
      utilisation: avgUtilisation,
      conflicts: overlaps.length,
      changes: changeRows.reduce((sum, row) => sum + Number(row.total), 0),
      openPositions: gaps.reduce((sum, gap) => sum + (gap.required - gap.filled), 0),
      avgStaffPerProject: projectRows.length
        ? Math.round((assignmentRows.length / projectRows.length) * 10) / 10
        : 0,
    },
    statusBreakdown: [...statusMap.entries()].map(([status, count]) => ({
      status: status as ProjectStatus,
      count,
    })),
    monthlyVolume,
    designationAllocation: [...designationMap.values()]
      .map((entry) => ({ name: entry.name, color: entry.color, count: entry.count, people: entry.people.size }))
      .sort((a, b) => b.count - a.count),
    departmentAllocation: [...departmentAllocationMap.values()].sort((a, b) => b.count - a.count),
    utilisation: utilisation.slice(0, 20),
    changeVolume: changeRows.map((row) => ({ date: row.day, count: Number(row.total) })).sort((a, b) => a.date.localeCompare(b.date)),
    changeBreakdown: changeBreakdownRows.map((row) => ({ changeType: row.changeType, count: Number(row.total) })),
    topProjects: topProjectRows.map((row) => ({
      projectId: row.projectId,
      name: row.name,
      code: row.code,
      headcount: Number(row.headcount),
      assignmentDays: Number(row.assignmentDays ?? 0),
    })),
  };
}

/** Every `YYYY-MM` from the month of `from` through the month of `to`, inclusive. */
export function monthsInRange(from: string, to: string): string[] {
  let year = Number(from.slice(0, 4));
  let month = Number(from.slice(5, 7));
  const endYear = Number(to.slice(0, 4));
  const endMonth = Number(to.slice(5, 7));
  const months: string[] = [];
  while (year < endYear || (year === endYear && month <= endMonth)) {
    months.push(`${year}-${String(month).padStart(2, "0")}`);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return months.length ? months : [from.slice(0, 7)];
}
