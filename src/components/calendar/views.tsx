"use client";

import * as React from "react";
import { AlertTriangle, ArrowRight, Clock, Lock, Plane, Users } from "lucide-react";
import { format, isSameMonth, isToday as dateFnsIsToday } from "date-fns";
import { Avatar } from "@/components/ui/controls";
import { cn } from "@/lib/utils";
import {
  addDaysOnly,
  eachDay,
  monthGrid,
  startOfWeekMonday,
  endOfWeekSunday,
  toDateOnly,
  formatRange,
} from "@/lib/dates";
import type { CalendarAssignment, CalendarPayload, CalendarProject, Conflict } from "@/lib/types";

type DragHandlers = {
  canDrag?: boolean;
  onMove?: (assignment: CalendarAssignment, newStart: string, newEnd: string) => void;
};

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function assignmentsForDay(assignments: CalendarAssignment[], day: string) {
  return assignments.filter((assignment) => assignment.startDate <= day && assignment.endDate >= day);
}

function conflictFor(conflicts: Record<string, Conflict[]>, id: string) {
  return conflicts[id]?.[0];
}

function AssignmentChip({
  assignment,
  conflict,
  draggable,
  onMove,
  compact,
}: {
  assignment: CalendarAssignment;
  conflict?: Conflict;
  draggable?: boolean;
  onMove?: DragHandlers["onMove"];
  compact?: boolean;
}) {
  const color = assignment.projectColor ?? "#6366f1";
  return (
    <div
      draggable={draggable}
      onDragStart={(event) => {
        if (!draggable) return;
        event.dataTransfer.setData("text/pf-assignment", assignment.id);
        event.dataTransfer.effectAllowed = "move";
      }}
      title={`${assignment.employeeName} · ${assignment.projectName}\n${formatRange(assignment.startDate, assignment.endDate)}${conflict ? `\n⚠ ${conflict.message}` : ""}`}
      className={cn(
        "group flex cursor-grab items-center gap-1 rounded border-l-2 bg-white px-1.5 py-1 text-[10px] leading-tight shadow-sm ring-1 ring-inset ring-slate-200 transition-shadow hover:shadow",
        compact ? "py-0.5" : "py-1",
        draggable && "active:cursor-grabbing",
      )}
      style={{ borderLeftColor: color }}
    >
      {conflict ? <AlertTriangle className="h-2.5 w-2.5 shrink-0 text-rose-500" /> : null}
      <span className="truncate font-medium text-slate-700">{assignment.employeeName.split(" ")[0]}</span>
      <span className="truncate text-slate-400">· {assignment.projectCode}</span>
    </div>
  );
}

export function CalendarMonthView({
  anchor,
  data,
  canDrag,
  onMove,
  onSelectDay,
}: {
  anchor: string;
  data: CalendarPayload;
  canDrag?: boolean;
  onMove?: (assignment: CalendarAssignment, newStart: string, newEnd: string) => void;
  onSelectDay: (day: string) => void;
}) {
  const grid = monthGrid(anchor);
  const weeks = chunk(grid, 7);
  const [dragOverDay, setDragOverDay] = React.useState<string | null>(null);

  function dropOnDay(event: React.DragEvent, day: string) {
    event.preventDefault();
    setDragOverDay(null);
    const id = event.dataTransfer.getData("text/pf-assignment");
    if (!id || !onMove) return;
    const assignment = data.assignments.find((item) => item.id === id);
    if (!assignment) return;
    if (day >= assignment.startDate && day <= assignment.endDate) return;
    const duration = eachDay(assignment.startDate, assignment.endDate).length - 1;
    onMove(assignment, day, addDaysOnly(day, duration));
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/80">
        {WEEKDAYS.map((day) => (
          <div
            key={day}
            className="px-2 py-1.5 text-center text-[10px] font-semibold uppercase tracking-wide text-slate-500"
          >
            {day}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {weeks.map((week, weekIndex) =>
          week.map((date) => {
            const day = toDateOnly(date);
            const inMonth = isSameMonth(date, new Date(`${anchor}T12:00:00`));
            const today = dateFnsIsToday(date);
            const dayAssignments = assignmentsForDay(data.assignments, day);
            const conflictCount = dayAssignments.filter((item) => conflictFor(data.conflicts, item.id)).length;
            return (
              <div
                key={day}
                onDragOver={(event) => {
                  if (!canDrag) return;
                  event.preventDefault();
                  setDragOverDay(day);
                }}
                onDragLeave={() => setDragOverDay((current) => (current === day ? null : current))}
                onDrop={(event) => dropOnDay(event, day)}
                onClick={() => onSelectDay(day)}
                className={cn(
                  "min-h-[104px] cursor-pointer border-b border-r border-slate-100 p-1.5 transition-colors hover:bg-slate-50/70",
                  !inMonth && "bg-slate-50/40",
                  dragOverDay === day && "bg-indigo-50 ring-2 ring-inset ring-indigo-300",
                  weekIndex === weeks.length - 1 && "border-b-0",
                )}
              >
                <div className="mb-1 flex items-center justify-between">
                  <span
                    className={cn(
                      "flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-semibold",
                      today ? "bg-indigo-600 text-white" : inMonth ? "text-slate-700" : "text-slate-400",
                    )}
                  >
                    {format(date, "d")}
                  </span>
                  {conflictCount ? (
                    <span className="inline-flex items-center gap-0.5 text-[9px] font-semibold text-rose-500">
                      <AlertTriangle className="h-2.5 w-2.5" /> {conflictCount}
                    </span>
                  ) : dayAssignments.length ? (
                    <span className="text-[9px] font-medium text-slate-400">{dayAssignments.length}</span>
                  ) : null}
                </div>
                <div className="flex flex-col gap-0.5">
                  {dayAssignments.slice(0, 3).map((assignment) => (
                    <AssignmentChip
                      key={assignment.id}
                      assignment={assignment}
                      conflict={conflictFor(data.conflicts, assignment.id)}
                      draggable={canDrag}
                      onMove={onMove}
                      compact
                    />
                  ))}
                  {dayAssignments.length > 3 ? (
                    <span className="pl-1 text-[9px] text-slate-400">+{dayAssignments.length - 3} more</span>
                  ) : null}
                </div>
              </div>
            );
          }),
        )}
      </div>
    </div>
  );
}

export function CalendarWeekView({
  data,
  canDrag,
  onMove,
}: {
  data: CalendarPayload;
  canDrag?: boolean;
  onMove?: (assignment: CalendarAssignment, newStart: string, newEnd: string) => void;
}) {
  const days = eachDay(data.from, data.to).map((date) => toDateOnly(date));
  const [dragOverDay, setDragOverDay] = React.useState<string | null>(null);

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/80">
        {days.map((day) => {
          const date = new Date(`${day}T12:00:00`);
          const today = dateFnsIsToday(date);
          return (
            <div key={day} className="border-r border-slate-200 px-2 py-2 text-center last:border-r-0">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                {format(date, "EEE")}
              </div>
              <div
                className={cn(
                  "mx-auto mt-1 flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold",
                  today ? "bg-indigo-600 text-white" : "text-slate-800",
                )}
              >
                {format(date, "d")}
              </div>
            </div>
          );
        })}
      </div>
      <div className="grid grid-cols-7">
        {days.map((day) => {
          const dayAssignments = assignmentsForDay(data.assignments, day);
          const availability = data.availability.filter(
            (row) => row.startDate <= day && row.endDate >= day && row.status === "approved",
          );
          return (
            <div
              key={day}
              onDragOver={(event) => {
                if (!canDrag) return;
                event.preventDefault();
                setDragOverDay(day);
              }}
              onDragLeave={() => setDragOverDay((current) => (current === day ? null : current))}
              onDrop={(event) => {
                event.preventDefault();
                setDragOverDay(null);
                const id = event.dataTransfer.getData("text/pf-assignment");
                const assignment = data.assignments.find((item) => item.id === id);
                if (!assignment || !onMove) return;
                if (day >= assignment.startDate && day <= assignment.endDate) return;
                const duration = eachDay(assignment.startDate, assignment.endDate).length - 1;
                onMove(assignment, day, addDaysOnly(day, duration));
              }}
              className={cn(
                "min-h-[300px] border-r border-slate-100 p-1.5 last:border-r-0",
                dragOverDay === day && "bg-indigo-50 ring-2 ring-inset ring-indigo-300",
              )}
            >
              <div className="flex flex-col gap-1">
                {dayAssignments.map((assignment) => (
                  <AssignmentChip
                    key={assignment.id}
                    assignment={assignment}
                    conflict={conflictFor(data.conflicts, assignment.id)}
                    draggable={canDrag}
                    onMove={onMove}
                  />
                ))}
                {availability.map((row) => (
                  <div
                    key={row.id}
                    className="flex items-center gap-1 rounded border border-dashed border-violet-200 bg-violet-50/60 px-1.5 py-0.5 text-[9px] text-violet-600"
                  >
                    <Plane className="h-2.5 w-2.5" /> {row.employeeName}
                  </div>
                ))}
                {!dayAssignments.length && !availability.length ? (
                  <span className="px-1 py-2 text-[9px] text-slate-300">—</span>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function CalendarDayView({
  data,
  canDrag,
  onMove,
}: {
  data: CalendarPayload;
  canDrag?: boolean;
  onMove?: (assignment: CalendarAssignment, newStart: string, newEnd: string) => void;
}) {
  const dayAssignments = assignmentsForDay(data.assignments, data.from);
  const availability = data.availability.filter(
    (row) => row.startDate <= data.from && row.endDate >= data.from && row.status === "approved",
  );
  const byProject = new Map<string, CalendarAssignment[]>();
  for (const assignment of dayAssignments) {
    const list = byProject.get(assignment.projectId) ?? [];
    list.push(assignment);
    byProject.set(assignment.projectId, list);
  }

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="flex flex-col gap-3 lg:col-span-2">
        {byProject.size === 0 ? (
          <div className="flex flex-col items-center gap-1.5 rounded-xl border border-dashed border-slate-200 bg-white px-6 py-16 text-center">
            <Clock className="h-5 w-5 text-slate-300" />
            <p className="text-sm font-medium text-slate-700">Nothing scheduled</p>
            <p className="text-xs text-slate-500">No one is scheduled on this day.</p>
          </div>
        ) : (
          Array.from(byProject.entries()).map(([projectId, list]) => {
            const first = list[0];
            return (
              <div key={projectId} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                <div
                  className="flex items-center gap-2 border-b border-slate-100 px-3 py-2"
                  style={{ backgroundColor: `${first.projectColor ?? "#6366f1"}12` }}
                >
                  <span
                    className="h-6 w-1 rounded-full"
                    style={{ backgroundColor: first.projectColor ?? "#6366f1" }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] font-semibold text-slate-800">{first.projectName}</div>
                    <div className="font-mono text-[10px] text-slate-400">{first.projectCode}</div>
                  </div>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600 ring-1 ring-inset ring-slate-200">
                    {list.length} people
                  </span>
                </div>
                <div className="flex flex-col divide-y divide-slate-50">
                  {list.map((assignment) => {
                    const conflict = conflictFor(data.conflicts, assignment.id);
                    return (
                      <div key={assignment.id} className="flex items-center gap-2.5 px-3 py-2">
                        <Avatar name={assignment.employeeName} color={assignment.employeeColor} size="sm" />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[12px] font-medium text-slate-800">
                            {assignment.employeeName}
                          </div>
                          <div className="truncate text-[10px] text-slate-500">
                            {assignment.designationName}
                            {assignment.isLead ? " · Lead" : ""}
                          </div>
                        </div>
                        {conflict ? (
                          <span
                            className="inline-flex items-center gap-1 rounded bg-rose-50 px-1.5 py-0.5 text-[9px] font-medium text-rose-600"
                            title={conflict.message}
                          >
                            <AlertTriangle className="h-2.5 w-2.5" /> Conflict
                          </span>
                        ) : null}
                        <span className="shrink-0 text-[10px] text-slate-400">
                          {formatRange(assignment.startDate, assignment.endDate, "dd MMM")}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="flex flex-col gap-3">
        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            <Users className="h-3.5 w-3.5" /> Team on leave
          </div>
          {availability.length === 0 ? (
            <p className="text-[11px] text-slate-400">No approved leave on this day.</p>
          ) : (
            <div className="flex flex-col gap-1.5">
              {availability.map((row) => (
                <div key={row.id} className="flex items-center gap-2 text-[11px] text-slate-600">
                  <Plane className="h-3 w-3 text-violet-500" /> {row.employeeName}
                  <span className="ml-auto text-[10px] text-slate-400">{row.type}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
          <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Production windows
          </div>
          <div className="flex flex-col gap-2">
            {data.projects
              .filter((project) => project.startDate <= data.from && project.endDate >= data.from)
              .map((project) => (
                <div key={project.id} className="flex items-center gap-2">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: project.color ?? "#6366f1" }}
                  />
                  <span className="min-w-0 flex-1 truncate text-[11px] text-slate-700">{project.name}</span>
                  <span className="text-[10px] text-slate-400">{project.assignmentCount}</span>
                </div>
              ))}
            {!data.projects.some(
              (project) => project.startDate <= data.from && project.endDate >= data.from,
            ) ? (
              <p className="text-[11px] text-slate-400">No productions in progress.</p>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

export function CalendarYearView({
  anchor,
  data,
  onSelectMonth,
}: {
  anchor: string;
  data: CalendarPayload;
  onSelectMonth: (day: string) => void;
}) {
  const year = new Date(`${anchor}T12:00:00`).getFullYear();
  const months = Array.from({ length: 12 }, (_, index) => new Date(year, index, 1, 12));

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
      {months.map((month) => {
        const grid = monthGrid(toDateOnly(month));
        return (
          <div key={month.getMonth()} className="rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm">
            <button
              type="button"
              onClick={() => onSelectMonth(toDateOnly(month))}
              className="mb-1.5 w-full text-left text-[12px] font-semibold text-slate-800 hover:text-indigo-700"
            >
              {format(month, "MMMM")}
            </button>
            <div className="grid grid-cols-7 gap-px text-center text-[9px] text-slate-400">
              {["M", "T", "W", "T", "F", "S", "S"].map((label, index) => (
                <span key={index}>{label}</span>
              ))}
              {grid.map((date) => {
                const day = toDateOnly(date);
                const inMonth = date.getMonth() === month.getMonth();
                const count = assignmentsForDay(data.assignments, day).length;
                const conflicts = assignmentsForDay(data.assignments, day).some((item) =>
                  conflictFor(data.conflicts, item.id),
                );
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => inMonth && onSelectMonth(day)}
                    className={cn(
                      "relative flex h-5 items-center justify-center rounded text-[9px]",
                      inMonth ? "text-slate-700 hover:bg-indigo-50" : "text-slate-300",
                      dateFnsIsToday(date) && "bg-indigo-600 font-semibold text-white hover:bg-indigo-600",
                    )}
                  >
                    {format(date, "d")}
                    {count && inMonth ? (
                      <span
                        className={cn(
                          "absolute bottom-0 h-0.5 w-0.5 rounded-full",
                          conflicts ? "bg-rose-500" : "bg-indigo-400",
                        )}
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function CalendarTimelineView({
  data,
  onOpenProject,
}: {
  data: CalendarPayload;
  onOpenProject: (projectId: string) => void;
}) {
  const days = eachDay(data.from, data.to).length;
  const dayWidth = 100 / days;
  const label = (date: Date) => format(date, "d MMM");

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center border-b border-slate-200 bg-slate-50/80 px-3 py-2">
        <div className="w-52 shrink-0 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
          Production
        </div>
        <div className="relative flex-1">
          <div className="flex justify-between text-[9px] text-slate-400">
            <span>{label(new Date(`${data.from}T12:00:00`))}</span>
            <span>{label(new Date(`${data.to}T12:00:00`))}</span>
          </div>
        </div>
      </div>
      <div className="flex flex-col divide-y divide-slate-100">
        {data.projects.length === 0 ? (
          <div className="px-4 py-12 text-center text-xs text-slate-500">No productions in this window.</div>
        ) : (
          data.projects.map((project) => {
            const start = project.startDate > data.from ? project.startDate : data.from;
            const end = project.endDate < data.to ? project.endDate : data.to;
            const offset = eachDay(data.from, start).length - 1;
            const length = eachDay(start, end).length;
            return (
              <div key={project.id} className="flex items-center px-3 py-1.5 hover:bg-slate-50/60">
                <button
                  type="button"
                  onClick={() => onOpenProject(project.id)}
                  className="flex w-52 shrink-0 items-center gap-2 pr-3 text-left"
                >
                  <span
                    className="h-5 w-1 shrink-0 rounded-full"
                    style={{ backgroundColor: project.color ?? "#6366f1" }}
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-[11px] font-medium text-slate-800">{project.name}</span>
                    <span className="block font-mono text-[9px] text-slate-400">{project.projectCode}</span>
                  </span>
                </button>
                <div className="relative h-6 flex-1 rounded bg-slate-50">
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => onOpenProject(project.id)}
                    onKeyDown={(event) => event.key === "Enter" && onOpenProject(project.id)}
                    className="absolute top-0.5 flex h-5 cursor-pointer items-center overflow-hidden rounded px-1.5 text-[9px] font-medium text-white shadow-sm transition-opacity hover:opacity-90"
                    style={{
                      left: `${offset * dayWidth}%`,
                      width: `${Math.max(length, 1) * dayWidth}%`,
                      backgroundColor: project.color ?? "#6366f1",
                    }}
                    title={`${project.name}\n${formatRange(project.startDate, project.endDate)}\n${project.assignmentCount} people`}
                  >
                    <span className="truncate">
                      {project.assignmentCount ? `${project.assignmentCount} people` : "Unstaffed"}
                    </span>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export function CalendarResourcesView({
  data,
  canEdit,
  onResize,
}: {
  data: CalendarPayload;
  canEdit?: boolean;
  onResize?: (assignment: CalendarAssignment, start: string, end: string) => void;
}) {
  const days = eachDay(data.from, data.to).length;
  const people = data.people;

  if (!people.length) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 bg-white px-6 py-16 text-center">
        <Users className="mx-auto h-5 w-5 text-slate-300" />
        <p className="mt-2 text-sm font-medium text-slate-700">No team members yet</p>
        <p className="text-xs text-slate-500">Add your production team to see their schedule here.</p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center border-b border-slate-200 bg-slate-50/80 px-3 py-2">
        <div className="w-44 shrink-0 text-[10px] font-semibold uppercase tracking-wide text-slate-500">Team member</div>
        <div className="flex flex-1 justify-between text-[9px] text-slate-400">
          <span>{format(new Date(`${data.from}T12:00:00`), "d MMM")}</span>
          <span>{format(new Date(`${data.to}T12:00:00`), "d MMM")}</span>
        </div>
      </div>
      <div className="flex max-h-[560px] flex-col divide-y divide-slate-100 overflow-y-auto">
        {people.map((person) => {
          const personAssignments = data.assignments.filter((assignment) => assignment.employeeId === person.id);
          const personAvailability = data.availability.filter(
            (row) => row.employeeId === person.id && row.status === "approved",
          );
          const employeeConflicts = data.employeeConflicts[person.id] ?? [];
          return (
            <div key={person.id} className="flex items-center px-3 py-1.5 hover:bg-slate-50/50">
              <div className="flex w-44 shrink-0 items-center gap-2 pr-3">
                <Avatar name={person.name} color={person.color} size="sm" />
                <div className="min-w-0">
                  <div className="flex items-center gap-1">
                    <span className="truncate text-[11px] font-medium text-slate-800">{person.name}</span>
                    {employeeConflicts.length ? (
                      <span title={employeeConflicts[0]?.message}>
                        <AlertTriangle className="h-3 w-3 shrink-0 text-rose-500" />
                      </span>
                    ) : null}
                  </div>
                  <div className="truncate text-[9px] text-slate-400">{person.designationName}</div>
                </div>
              </div>
              <div className="relative h-7 flex-1 rounded bg-slate-50">
                {personAvailability.map((row) => {
                  const start = row.startDate > data.from ? row.startDate : data.from;
                  const end = row.endDate < data.to ? row.endDate : data.to;
                  const offset = eachDay(data.from, start).length - 1;
                  const length = eachDay(start, end).length;
                  return (
                    <div
                      key={row.id}
                      className="absolute top-0 h-7 rounded opacity-70"
                      style={{
                        left: `${offset * (100 / days)}%`,
                        width: `${length * (100 / days)}%`,
                        backgroundImage:
                          "repeating-linear-gradient(45deg, #ede9fe, #ede9fe 4px, #f5f3ff 4px, #f5f3ff 8px)",
                      }}
                      title={`On leave: ${formatRange(row.startDate, row.endDate)}`}
                    />
                  );
                })}
                {personAssignments.map((assignment) => {
                  const start = assignment.startDate > data.from ? assignment.startDate : data.from;
                  const end = assignment.endDate < data.to ? assignment.endDate : data.to;
                  const offset = eachDay(data.from, start).length - 1;
                  const length = eachDay(start, end).length;
                  return (
                    <ResizableBar
                      key={assignment.id}
                      assignment={assignment}
                      offset={offset}
                      length={length}
                      days={days}
                      canEdit={!!canEdit}
                      onResize={onResize}
                      conflict={conflictFor(data.conflicts, assignment.id)}
                    />
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ResizableBar({
  assignment,
  offset,
  length,
  days,
  canEdit,
  onResize,
  conflict,
}: {
  assignment: CalendarAssignment;
  offset: number;
  length: number;
  days: number;
  canEdit: boolean;
  onResize?: (assignment: CalendarAssignment, start: string, end: string) => void;
  conflict?: Conflict;
}) {
  const trackRef = React.useRef<HTMLDivElement>(null);
  const [preview, setPreview] = React.useState<{ start: string; end: string } | null>(null);
  const drag = React.useRef<{
    mode: "move" | "start" | "end";
    x: number;
    trackWidth: number;
    start: string;
    end: string;
  } | null>(null);

  const start = preview?.start ?? assignment.startDate;
  const end = preview?.end ?? assignment.endDate;

  React.useEffect(() => {
    if (!preview) return;
    function onMove(event: PointerEvent) {
      const current = drag.current;
      if (!current) return;
      const deltaDays = Math.round((event.clientX - current.x) / (current.trackWidth / days));
      if (current.mode === "move") {
        const duration = eachDay(current.start, current.end).length - 1;
        const newStart = addDaysOnly(current.start, deltaDays);
        setPreview({ start: newStart, end: addDaysOnly(newStart, duration) });
      } else if (current.mode === "end") {
        const newEnd = addDaysOnly(current.end, deltaDays);
        if (newEnd >= current.start) setPreview({ start: current.start, end: newEnd });
      } else {
        const newStart = addDaysOnly(current.start, deltaDays);
        if (newStart <= current.end) setPreview({ start: newStart, end: current.end });
      }
    }
    function onUp() {
      const current = drag.current;
      drag.current = null;
      setPreview((value) => {
        if (current && value && onResize && (value.start !== current.start || value.end !== current.end)) {
          onResize(assignment, value.start, value.end);
        }
        return null;
      });
    }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [preview, days, assignment, onResize]);

  function begin(mode: "move" | "start" | "end", event: React.PointerEvent) {
    if (!canEdit) return;
    event.preventDefault();
    event.stopPropagation();
    const trackWidth = trackRef.current?.parentElement?.clientWidth ?? 1;
    drag.current = { mode, x: event.clientX, trackWidth, start: assignment.startDate, end: assignment.endDate };
    setPreview({ start: assignment.startDate, end: assignment.endDate });
  }

  const startOffset = eachDay(assignment.startDate > start ? assignment.startDate : start, start).length - 1;
  const left = startOffset >= 0 ? Math.max(0, offset + startOffset) : offset;
  const currentLength = eachDay(start, end).length;

  return (
    <div
      ref={trackRef}
      onPointerDown={(event) => begin("move", event)}
      className={cn(
        "group/bar absolute top-1 flex h-5 items-center overflow-hidden rounded px-1.5 text-[9px] font-medium text-white shadow-sm",
        canEdit && "cursor-grab active:cursor-grabbing",
      )}
      style={{
        left: `${left * (100 / days)}%`,
        width: `${Math.max(currentLength, 1) * (100 / days)}%`,
        backgroundColor: assignment.projectColor ?? "#6366f1",
      }}
      title={`${assignment.projectName}\n${formatRange(start, end)}${conflict ? `\n⚠ ${conflict.message}` : ""}`}
    >
      {conflict ? <AlertTriangle className="mr-0.5 h-2.5 w-2.5 shrink-0" /> : null}
      <span className="truncate">{assignment.projectCode}</span>
      {canEdit ? (
        <>
          <button
            type="button"
            aria-label="Resize start"
            onPointerDown={(event) => begin("start", event)}
            className="absolute inset-y-0 left-0 w-1.5 cursor-ew-resize bg-white/30 opacity-0 group-hover/bar:opacity-100"
          />
          <button
            type="button"
            aria-label="Resize end"
            onPointerDown={(event) => begin("end", event)}
            className="absolute inset-y-0 right-0 w-1.5 cursor-ew-resize bg-white/30 opacity-0 group-hover/bar:opacity-100"
          />
        </>
      ) : null}
    </div>
  );
}

export function CalendarAgenda({ data }: { data: CalendarPayload }) {
  const days = eachDay(data.from, data.to)
    .map((date) => toDateOnly(date))
    .filter((day) => assignmentsForDay(data.assignments, day).length > 0);

  if (!days.length) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 bg-white px-6 py-10 text-center text-xs text-slate-500">
        Nothing scheduled in this window.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 lg:hidden">
      {days.map((day) => (
        <div key={day} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              {format(new Date(`${day}T12:00:00`), "EEE dd MMM")}
            </span>
            <span className="text-[10px] text-slate-400">
              {assignmentsForDay(data.assignments, day).length} people
            </span>
          </div>
          <div className="flex flex-col gap-1">
            {assignmentsForDay(data.assignments, day).map((assignment) => (
              <div key={assignment.id} className="flex items-center gap-2">
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: assignment.projectColor ?? "#6366f1" }}
                />
                <span className="truncate text-[11px] text-slate-700">{assignment.employeeName}</span>
                <span className="ml-auto truncate text-[10px] text-slate-400">
                  {assignment.projectCode} · {assignment.designationName}
                </span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function CalendarMonthAgendaHint() {
  return (
    <div className="flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[10px] text-slate-500 lg:hidden">
      <Lock className="h-3 w-3" /> Agenda view shown below the month grid on smaller screens.
      <ArrowRight className="h-3 w-3" />
    </div>
  );
}

function chunk<T>(items: T[], size: number): T[][] {
  const result: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    result.push(items.slice(index, index + size));
  }
  return result;
}

export { startOfWeekMonday, endOfWeekSunday };
