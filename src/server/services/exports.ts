import type { AppDatabase } from "@/server/db/client";
import type { AuthUser } from "@/lib/auth";
import { listProjects } from "@/server/services/projects";
import { listAssignments } from "@/server/services/assignments";
import { getCalendar } from "@/server/services/calendar";
import { PROJECT_STATUS_META, PRIORITY_META, ASSIGNMENT_STATUS_META, PROJECT_TYPE_LABELS } from "@/lib/constants";
import { formatRange } from "@/lib/dates";

/** Read every page of a paginated list, so exports are never silently truncated. */
async function fetchAll<T>(load: (page: number) => Promise<{ items: T[]; totalPages: number }>): Promise<T[]> {
  const items: T[] = [];
  for (let page = 1; ; page += 1) {
    const result = await load(page);
    items.push(...result.items);
    if (page >= result.totalPages || !result.items.length) return items;
  }
}

export type ExportTable = { filename: string; rows: (string | number | null | undefined)[][] };

export async function projectsExport(db: AppDatabase, user: AuthUser): Promise<ExportTable> {
  const items = await fetchAll((page) =>
    listProjects(db, user, { archived: "all", page, pageSize: 100, sort: "startDate", dir: "asc" }),
  );
  return {
    filename: `productionflow-projects-${new Date().toISOString().slice(0, 10)}.csv`,
    rows: [
      [
        "Code",
        "Project",
        "Status",
        "Priority",
        "Type",
        "Client",
        "Venue",
        "Start",
        "End",
        "Show date",
        "Assignments",
        "Open positions",
        "Progress %",
      ],
      ...items.map((project) => [
        project.projectCode,
        project.name,
        PROJECT_STATUS_META[project.status]?.label ?? project.status,
        PRIORITY_META[project.priority]?.label ?? project.priority,
        PROJECT_TYPE_LABELS[project.projectType] ?? project.projectType,
        project.client?.name ?? "",
        project.venue?.name ?? "",
        project.startDate,
        project.endDate,
        project.showDate ?? "",
        project.assignmentCount,
        project.openPositions,
        project.progress,
      ]),
    ],
  };
}

export async function assignmentsExport(db: AppDatabase, user: AuthUser): Promise<ExportTable> {
  const items = await fetchAll((page) => listAssignments(db, user, { page, pageSize: 100 }));
  return {
    filename: `productionflow-assignments-${new Date().toISOString().slice(0, 10)}.csv`,
    rows: [
      [
        "Project code",
        "Project",
        "Team code",
        "Team member",
        "Designation",
        "Department",
        "Start",
        "End",
        "Status",
        "Lead",
        "Override",
        "Notes",
      ],
      ...items.map((assignment) => [
        assignment.projectCode,
        assignment.projectName,
        assignment.employeeCode,
        assignment.employeeName,
        assignment.designationName,
        assignment.departmentName,
        assignment.startDate,
        assignment.endDate,
        ASSIGNMENT_STATUS_META[assignment.status]?.label ?? assignment.status,
        assignment.isLead ? "Yes" : "No",
        assignment.overrideConflicts ? "Yes" : "No",
        assignment.notes ?? "",
      ]),
    ],
  };
}

function icsEscape(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
}

function icsDate(dateOnly: string, endOfDay = false) {
  return `${dateOnly.replace(/-/g, "")}${endOfDay ? "T235900" : "T090000"}`;
}

export async function calendarExport(
  db: AppDatabase,
  user: AuthUser,
  range: { from: string; to: string },
): Promise<{ filename: string; body: string }> {
  const calendar = await getCalendar(db, user, { ...range, view: "month" });
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//ProductionFlow//Production Calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:ProductionFlow Productions",
  ];

  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

  for (const project of calendar.projects) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${project.id}@productionflow`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${icsDate(project.startDate)}`,
      `DTEND;VALUE=DATE:${icsDate(project.endDate, true)}`,
      `SUMMARY:${icsEscape(`${project.projectCode} · ${project.name}`)}`,
      `DESCRIPTION:${icsEscape(
        `${PROJECT_STATUS_META[project.status]?.label ?? project.status}. ${project.assignmentCount} people assigned. Roles: ${project.roles.join(", ")}`,
      )}`,
      `STATUS:${project.status === "cancelled" ? "CANCELLED" : project.status === "confirmed" || project.status === "live" ? "CONFIRMED" : "TENTATIVE"}`,
      "END:VEVENT",
    );
  }

  for (const assignment of calendar.assignments) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${assignment.id}@productionflow`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${icsDate(assignment.startDate)}`,
      `DTEND;VALUE=DATE:${icsDate(assignment.endDate, true)}`,
      `SUMMARY:${icsEscape(`${assignment.employeeName} — ${assignment.designationName} · ${assignment.projectName}`)}`,
      `DESCRIPTION:${icsEscape(
        `${formatRange(assignment.startDate, assignment.endDate)} · ${ASSIGNMENT_STATUS_META[assignment.status]?.label ?? assignment.status}`,
      )}`,
      "END:VEVENT",
    );
  }

  lines.push("END:VCALENDAR");
  return {
    filename: `productionflow-calendar-${range.from}-to-${range.to}.ics`,
    body: lines.join("\r\n"),
  };
}
