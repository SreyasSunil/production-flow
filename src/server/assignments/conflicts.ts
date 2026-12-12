import { and, eq, gte, lte, ne } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import {
  employeeAvailability,
  employees,
  projects,
  projectAssignments,
} from "@/server/db/schema";
import type { Conflict } from "@/lib/types";
import { formatRange } from "@/lib/dates";
import { visaConflictsForBooking } from "@/server/services/travel";

export type ConflictCheckInput = {
  employeeId: string;
  projectId: string;
  startDate: string;
  endDate: string;
  excludeAssignmentId?: string;
  designationId?: string;
};

export function hasBlockingConflicts(conflicts: Conflict[]) {
  return conflicts.some((conflict) => conflict.severity === "error");
}

export function conflictSummaryText(conflicts: Conflict[]) {
  return conflicts.map((conflict) => conflict.message).join(" ");
}

/**
 * Detects overlaps, approved leave, inactive employees and assignments that
 * fall outside the project window. Pure read-only — safe to call before write.
 */
export async function detectConflicts(
  db: AppDatabase,
  input: ConflictCheckInput,
): Promise<Conflict[]> {
  const { employeeId, projectId, startDate, endDate, excludeAssignmentId } = input;
  const conflicts: Conflict[] = [];

  const [employee] = await db
    .select({
      id: employees.id,
      firstName: employees.firstName,
      lastName: employees.lastName,
      status: employees.status,
      designationId: employees.designationId,
    })
    .from(employees)
    .where(eq(employees.id, employeeId))
    .limit(1);

  if (!employee) {
    return [
      {
        type: "inactive_employee",
        severity: "error",
        message: "Crew member not found.",
      },
    ];
  }
  const employeeName = `${employee.firstName} ${employee.lastName}`;

  if (employee.status !== "active") {
    conflicts.push({
      type: "inactive_employee",
      severity: "error",
      message: `${employeeName} is currently ${employee.status === "on_leave" ? "on leave" : "inactive"} and cannot be scheduled.`,
    });
  }

  if (input.designationId && input.designationId !== employee.designationId) {
    conflicts.push({
      type: "role_mismatch",
      severity: "info",
      message: `Project role differs from ${employeeName}'s permanent designation.`,
    });
  }

  const overlapConditions = [
    eq(projectAssignments.employeeId, employeeId),
    ne(projectAssignments.status, "cancelled"),
    lte(projectAssignments.startDate, endDate),
    gte(projectAssignments.endDate, startDate),
  ];
  if (excludeAssignmentId) overlapConditions.push(ne(projectAssignments.id, excludeAssignmentId));

  const overlaps = await db
    .select({
      id: projectAssignments.id,
      projectId: projectAssignments.projectId,
      projectName: projects.name,
      startDate: projectAssignments.startDate,
      endDate: projectAssignments.endDate,
      status: projectAssignments.status,
    })
    .from(projectAssignments)
    .innerJoin(projects, eq(projects.id, projectAssignments.projectId))
    .where(and(...overlapConditions));

  for (const overlap of overlaps) {
    conflicts.push({
      type: "overlap",
      severity: "error",
      message: `${employeeName} is already booked on ${overlap.projectName} (${formatRange(overlap.startDate, overlap.endDate)}).`,
      assignmentId: overlap.id,
      projectId: overlap.projectId,
      projectName: overlap.projectName,
      startDate: String(overlap.startDate).slice(0, 10),
      endDate: String(overlap.endDate).slice(0, 10),
      status: overlap.status,
    });
  }

  const leave = await db
    .select({
      id: employeeAvailability.id,
      type: employeeAvailability.type,
      startDate: employeeAvailability.startDate,
      endDate: employeeAvailability.endDate,
      reason: employeeAvailability.reason,
    })
    .from(employeeAvailability)
    .where(
      and(
        eq(employeeAvailability.employeeId, employeeId),
        eq(employeeAvailability.status, "approved"),
        lte(employeeAvailability.startDate, endDate),
        gte(employeeAvailability.endDate, startDate),
      ),
    );

  for (const block of leave) {
    conflicts.push({
      type: "availability",
      severity: "error",
      message: `${employeeName} has approved ${block.type} from ${formatRange(block.startDate, block.endDate)}${block.reason ? ` — ${block.reason}` : ""}.`,
      availabilityId: block.id,
      startDate: String(block.startDate).slice(0, 10),
      endDate: String(block.endDate).slice(0, 10),
    });
  }

  const [project] = await db
    .select({
      id: projects.id,
      name: projects.name,
      startDate: projects.startDate,
      endDate: projects.endDate,
    })
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);

  if (!project) {
    conflicts.push({ type: "outside_project", severity: "error", message: "Project not found." });
    return conflicts;
  }

  if (startDate < String(project.startDate).slice(0, 10) || endDate > String(project.endDate).slice(0, 10)) {
    conflicts.push({
      type: "outside_project",
      severity: "warning",
      message: `Allocation extends beyond ${project.name}'s project window (${formatRange(project.startDate, project.endDate)}).`,
      projectId: project.id,
      projectName: project.name,
      startDate: String(project.startDate).slice(0, 10),
      endDate: String(project.endDate).slice(0, 10),
    });
  }

  // Jobs abroad count days against the person's visa; going past the allowance blocks the booking.
  conflicts.push(
    ...(await visaConflictsForBooking(db, { employeeId, projectId, startDate, endDate, excludeAssignmentId })),
  );

  const severityRank = { error: 0, warning: 1, info: 2 };
  return conflicts.sort((a, b) => severityRank[a.severity] - severityRank[b.severity]);
}
