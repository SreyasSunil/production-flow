import { alias } from "drizzle-orm/pg-core";
import { eq } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import {
  assignmentChangeEvents,
  clients,
  departments,
  designations,
  employees,
  projects,
  projectAssignments,
  users,
  venues,
} from "@/server/db/schema";
import type { AssignmentRow, HistoryEvent } from "@/lib/types";
import type { AssignmentStatus, ChangeType, EmployeeStatus, Priority, ProjectStatus } from "@/lib/constants";

const prevEmployee = alias(employees, "prev_employee");
const newEmployee = alias(employees, "new_employee");
const prevRole = alias(designations, "prev_role");
const newRole = alias(designations, "new_role");

export function assignmentColumns() {
  return {
    id: projectAssignments.id,
    projectId: projects.id,
    projectName: projects.name,
    projectCode: projects.projectCode,
    projectStatus: projects.status,
    projectColor: projects.color,
    clientName: clients.name,
    venueName: venues.name,
    employeeId: employees.id,
    employeeFirst: employees.firstName,
    employeeLast: employees.lastName,
    employeeCode: employees.employeeCode,
    employeeColor: employees.avatarColor,
    employeeStatus: employees.status,
    designationId: designations.id,
    designationName: designations.name,
    designationColor: designations.color,
    departmentId: departments.id,
    departmentName: departments.name,
    startDate: projectAssignments.startDate,
    endDate: projectAssignments.endDate,
    status: projectAssignments.status,
    isLead: projectAssignments.isLead,
    notes: projectAssignments.notes,
    overrideConflicts: projectAssignments.overrideConflicts,
    overrideReason: projectAssignments.overrideReason,
    version: projectAssignments.version,
    assignedById: projectAssignments.assignedById,
    createdAt: projectAssignments.createdAt,
    updatedAt: projectAssignments.updatedAt,
  };
}

export function assignmentJoins() {
  return {
    project: projects,
    client: clients,
    venue: venues,
    employee: employees,
    designation: designations,
    department: departments,
  };
}

type AssignmentSelectRow = {
  id: string;
  projectId: string;
  projectName: string;
  projectCode: string;
  projectStatus: ProjectStatus;
  projectColor: string | null;
  clientName: string | null;
  venueName: string | null;
  employeeId: string;
  employeeFirst: string;
  employeeLast: string;
  employeeCode: string;
  employeeColor: string;
  employeeStatus: EmployeeStatus;
  designationId: string;
  designationName: string;
  designationColor: string;
  departmentId: string;
  departmentName: string;
  startDate: string;
  endDate: string;
  status: AssignmentStatus;
  isLead: boolean;
  notes: string | null;
  overrideConflicts: boolean;
  overrideReason: string | null;
  version: number;
  assignedById: string | null;
  assignedByName?: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
};

export function mapAssignment(row: AssignmentSelectRow): AssignmentRow {
  return {
    id: row.id,
    projectId: row.projectId,
    projectName: row.projectName,
    projectCode: row.projectCode,
    projectStatus: row.projectStatus,
    projectColor: row.projectColor,
    clientName: row.clientName,
    venueName: row.venueName,
    employeeId: row.employeeId,
    employeeName: `${row.employeeFirst} ${row.employeeLast}`,
    employeeCode: row.employeeCode,
    employeeColor: row.employeeColor,
    employeeStatus: row.employeeStatus,
    designationId: row.designationId,
    designationName: row.designationName,
    designationColor: row.designationColor,
    departmentId: row.departmentId,
    departmentName: row.departmentName,
    startDate: String(row.startDate).slice(0, 10),
    endDate: String(row.endDate).slice(0, 10),
    status: row.status,
    isLead: row.isLead,
    notes: row.notes,
    overrideConflicts: row.overrideConflicts,
    overrideReason: row.overrideReason,
    version: row.version,
    assignedBy: row.assignedByName ?? null,
    createdAt: new Date(row.createdAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
  };
}

/** Full assignment rows with project/employee/role joins. */
export async function selectAssignments(
  db: AppDatabase,
  opts: { where?: SQL; limit?: number; offset?: number; orderBy?: SQL } = {},
) {
  const base = db
    .select({
      ...assignmentColumns(),
      assignedByName: users.name,
    })
    .from(projectAssignments)
    .innerJoin(projects, eq(projects.id, projectAssignments.projectId))
    .innerJoin(employees, eq(employees.id, projectAssignments.employeeId))
    .innerJoin(designations, eq(designations.id, projectAssignments.designationId))
    .innerJoin(departments, eq(departments.id, employees.departmentId))
    .leftJoin(clients, eq(clients.id, projects.clientId))
    .leftJoin(venues, eq(venues.id, projects.venueId))
    .leftJoin(users, eq(users.id, projectAssignments.assignedById));

  const filtered = opts.where ? base.where(opts.where) : base;
  const ordered = filtered.orderBy(opts.orderBy ?? projectAssignments.startDate);
  const limited = opts.limit ? ordered.limit(opts.limit) : ordered;
  const rows = opts.offset ? await limited.offset(opts.offset) : await limited;
  return rows.map(mapAssignment);
}

export function historyColumns() {
  return {
    id: assignmentChangeEvents.id,
    assignmentId: assignmentChangeEvents.assignmentId,
    employeeId: assignmentChangeEvents.employeeId,
    employeeFirst: employees.firstName,
    employeeLast: employees.lastName,
    employeeColor: employees.avatarColor,
    projectId: projects.id,
    projectName: projects.name,
    projectCode: projects.projectCode,
    changeType: assignmentChangeEvents.changeType,
    previousEmployeeId: assignmentChangeEvents.previousEmployeeId,
    previousEmployeeFirst: prevEmployee.firstName,
    previousEmployeeLast: prevEmployee.lastName,
    newEmployeeId: assignmentChangeEvents.newEmployeeId,
    newEmployeeFirst: newEmployee.firstName,
    newEmployeeLast: newEmployee.lastName,
    previousRoleId: assignmentChangeEvents.previousRoleId,
    previousRoleName: prevRole.name,
    newRoleId: assignmentChangeEvents.newRoleId,
    newRoleName: newRole.name,
    previousStartDate: assignmentChangeEvents.previousStartDate,
    newStartDate: assignmentChangeEvents.newStartDate,
    previousEndDate: assignmentChangeEvents.previousEndDate,
    newEndDate: assignmentChangeEvents.newEndDate,
    previousStatus: assignmentChangeEvents.previousStatus,
    newStatus: assignmentChangeEvents.newStatus,
    previousNotes: assignmentChangeEvents.previousNotes,
    newNotes: assignmentChangeEvents.newNotes,
    reason: assignmentChangeEvents.reason,
    overrideConflicts: assignmentChangeEvents.overrideConflicts,
    conflictSummary: assignmentChangeEvents.conflictSummary,
    changedById: assignmentChangeEvents.changedById,
    changedByName: users.name,
    changedAt: assignmentChangeEvents.changedAt,
  };
}

export function historyJoins() {
  return {
    employee: employees,
    project: projects,
    prevEmployee,
    newEmployee,
    prevRole,
    newRole,
    user: users,
  };
}

type HistoryRow = ReturnType<typeof historyColumns>;

function fullName(first?: string | null, last?: string | null) {
  if (!first && !last) return null;
  return `${first ?? ""} ${last ?? ""}`.trim();
}

export function mapHistory(row: Record<string, unknown>): HistoryEvent {
  const r = row as unknown as {
    id: string;
    assignmentId: string;
    employeeId: string;
    employeeFirst: string;
    employeeLast: string;
    employeeColor: string;
    projectId: string;
    projectName: string;
    projectCode: string;
    changeType: ChangeType;
    previousEmployeeId: string | null;
    newEmployeeId: string | null;
    previousEmployeeFirst: string | null;
    previousEmployeeLast: string | null;
    newEmployeeFirst: string | null;
    newEmployeeLast: string | null;
    previousRoleId: string | null;
    previousRoleName: string | null;
    newRoleId: string | null;
    newRoleName: string | null;
    previousStartDate: string | null;
    newStartDate: string | null;
    previousEndDate: string | null;
    newEndDate: string | null;
    previousStatus: AssignmentStatus | null;
    newStatus: AssignmentStatus | null;
    previousNotes: string | null;
    newNotes: string | null;
    reason: string | null;
    overrideConflicts: boolean;
    conflictSummary: unknown;
    changedById: string | null;
    changedByName: string | null;
    changedAt: Date | string;
  };
  return {
    id: r.id,
    assignmentId: r.assignmentId,
    employeeId: r.employeeId,
    employeeName: `${r.employeeFirst} ${r.employeeLast}`,
    employeeColor: r.employeeColor,
    projectId: r.projectId,
    projectName: r.projectName,
    projectCode: r.projectCode,
    changeType: r.changeType,
    previousEmployeeId: r.previousEmployeeId,
    previousEmployeeName: fullName(r.previousEmployeeFirst, r.previousEmployeeLast),
    newEmployeeId: r.newEmployeeId,
    newEmployeeName: fullName(r.newEmployeeFirst, r.newEmployeeLast),
    previousRoleId: r.previousRoleId,
    previousRoleName: r.previousRoleName,
    newRoleId: r.newRoleId,
    newRoleName: r.newRoleName,
    previousStartDate: r.previousStartDate ? String(r.previousStartDate).slice(0, 10) : null,
    newStartDate: r.newStartDate ? String(r.newStartDate).slice(0, 10) : null,
    previousEndDate: r.previousEndDate ? String(r.previousEndDate).slice(0, 10) : null,
    newEndDate: r.newEndDate ? String(r.newEndDate).slice(0, 10) : null,
    previousStatus: r.previousStatus,
    newStatus: r.newStatus,
    previousNotes: r.previousNotes,
    newNotes: r.newNotes,
    reason: r.reason,
    overrideConflicts: r.overrideConflicts,
    conflictSummary: r.conflictSummary,
    changedById: r.changedById,
    changedByName: r.changedByName,
    changedAt: new Date(r.changedAt).toISOString(),
  };
}

// Type-only export kept for consumers that build custom selects.
export type { HistoryRow };
