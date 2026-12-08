"use client";

import { CalendarSkeleton, SkeletonRegion } from "@/components/skeletons";
import * as React from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Filter,
  Plus,
  RotateCcw,
  Save,
  Search,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Checkbox, Switch } from "@/components/ui/controls";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PageHeader, Spinner } from "@/components/ui/layout-bits";
import {
  CalendarAgenda,
  CalendarDayView,
  CalendarMonthView,
  CalendarResourcesView,
  CalendarTimelineView,
  CalendarWeekView,
  CalendarYearView,
} from "@/components/calendar/views";
import { AssignmentForm } from "@/components/forms/assignment-form";
import { useCalendar, useLookups } from "@/lib/queries";
import { apiFetch, ApiError, queryKeys } from "@/lib/client";
import { useSession } from "@/components/shell/session";
import { can } from "@/components/shell/nav-config";
import {
  addDaysOnly,
  addMonthsOnly,
  addYear,
  eachDay,
  endOfWeekSunday,
  formatDate,
  monthGrid,
  startOfWeekMonday,
  todayDateOnly,
  toDateOnly,
} from "@/lib/dates";
import { PROJECT_STATUSES, PROJECT_STATUS_META } from "@/lib/constants";
import type { CalendarAssignment, SavedView } from "@/lib/types";
import { cn } from "@/lib/utils";

type CalendarView = "day" | "week" | "month" | "year" | "timeline" | "resources";

const VIEWS: Array<{ value: CalendarView; label: string }> = [
  { value: "resources", label: "Team" },
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
  { value: "timeline", label: "Timeline" },
];

function rangeFor(view: CalendarView, anchor: string) {
  if (view === "day") return { from: anchor, to: anchor };
  if (view === "week" || view === "resources") {
    return { from: startOfWeekMonday(anchor), to: endOfWeekSunday(anchor) };
  }
  if (view === "year") {
    const year = new Date(`${anchor}T12:00:00`).getFullYear();
    return { from: `${year}-01-01`, to: `${year}-12-31` };
  }
  if (view === "timeline") {
    return { from: addDaysOnly(startOfWeekMonday(anchor), -14), to: addDaysOnly(endOfWeekSunday(anchor), 45) };
  }
  const grid = monthGrid(anchor);
  return { from: toDateOnly(grid[0]), to: toDateOnly(grid[grid.length - 1]) };
}

function periodLabel(view: CalendarView, anchor: string) {
  if (view === "day") return formatDate(anchor, "EEEE, dd MMMM yyyy");
  if (view === "week") {
    return `${formatDate(startOfWeekMonday(anchor), "dd MMM")} – ${formatDate(endOfWeekSunday(anchor), "dd MMM yyyy")}`;
  }
  if (view === "month") return formatDate(anchor, "MMMM yyyy");
  if (view === "year") return formatDate(anchor, "yyyy");
  if (view === "timeline") {
    const range = rangeFor(view, anchor);
    return `${formatDate(range.from, "dd MMM")} – ${formatDate(range.to, "dd MMM yyyy")}`;
  }
  return `${formatDate(startOfWeekMonday(anchor), "dd MMM")} – ${formatDate(endOfWeekSunday(anchor), "dd MMM yyyy")}`;
}

function shift(view: CalendarView, anchor: string, direction: 1 | -1) {
  if (view === "day") return addDaysOnly(anchor, direction);
  if (view === "week" || view === "resources") return addDaysOnly(anchor, 7 * direction);
  if (view === "month" || view === "timeline") return addMonthsOnly(anchor, direction);
  return addYear(anchor, direction);
}

export default function CalendarPage() {
  const user = useSession();
  const queryClient = useQueryClient();
  const { data: lookups } = useLookups();
  const [view, setView] = React.useState<CalendarView>("resources");
  const [anchor, setAnchor] = React.useState(todayDateOnly());
  const [status, setStatus] = React.useState("");
  const [projectId, setProjectId] = React.useState("");
  const [employeeId, setEmployeeId] = React.useState("");
  const [designationId, setDesignationId] = React.useState("");
  const [filtersOpen, setFiltersOpen] = React.useState(false);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [defaultProject, setDefaultProject] = React.useState<string | undefined>();
  const [saveOpen, setSaveOpen] = React.useState(false);
  const [viewName, setViewName] = React.useState("");
  const [shared, setShared] = React.useState(false);
  const [savedViews, setSavedViews] = React.useState<SavedView[]>([]);
  const appliedInitial = React.useRef(false);

  const range = React.useMemo(() => rangeFor(view, anchor), [view, anchor]);

  const filters = React.useMemo(
    () => ({
      from: range.from,
      to: range.to,
      view,
      statuses: status || undefined,
      projectIds: projectId || undefined,
      employeeIds: employeeId || undefined,
      designationIds: designationId || undefined,
    }),
    [range.from, range.to, view, status, projectId, employeeId, designationId],
  );

  const { data, isLoading, isFetching, isError, refetch } = useCalendar(filters);

  React.useEffect(() => {
    if (data?.savedViews) setSavedViews(data.savedViews);
  }, [data?.savedViews]);

  // Apply deep links from topbar/project/team shortcuts.
  React.useEffect(() => {
    if (appliedInitial.current) return;
    const params = new URLSearchParams(window.location.search);
    const projectParam = params.get("project");
    const employeeParam = params.get("employee");
    if (projectParam) setProjectId(projectParam);
    if (employeeParam) setEmployeeId(employeeParam);
    if (params.get("new") === "1") setCreateOpen(true);
    appliedInitial.current = true;
  }, []);

  const canDrag = can(user, "calendar.manage") && can(user, "assignments.update");

  const moveMutation = useMutation({
    mutationFn: (payload: { assignment: CalendarAssignment; start: string; end: string; reason: string }) =>
      apiFetch(`/api/assignments/${payload.assignment.id}`, {
        method: "PATCH",
        body: { startDate: payload.start, endDate: payload.end, reason: payload.reason },
      }),
    onSuccess: () => {
      toast.success("Schedule updated. The change is recorded in history.");
      invalidateCalendar(queryClient);
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Unable to reschedule."),
  });

  function moveAssignment(assignment: CalendarAssignment, start: string, end: string, reason: string) {
    moveMutation.mutate({ assignment, start, end, reason });
  }

  const saveView = useMutation({
    mutationFn: () =>
      apiFetch<SavedView>("/api/calendar/views", {
        method: "POST",
        body: {
          name: viewName,
          isShared: shared,
          config: {
            view,
            status,
            projectId,
            employeeId,
            designationId,
          },
        },
      }),
    onSuccess: (saved) => {
      setSavedViews((current) => [...current, saved]);
      setSaveOpen(false);
      setViewName("");
      toast.success("Calendar view saved.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Unable to save view."),
  });

  const removeView = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/calendar/views/${id}`, { method: "DELETE" }),
    onSuccess: (_result, id) => {
      setSavedViews((current) => current.filter((item) => item.id !== id));
      toast.success("Saved view removed.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Unable to remove view."),
  });

  function applyView(saved: SavedView) {
    const config = saved.config as Record<string, string>;
    setView((config.view as CalendarView) ?? "month");
    setStatus(config.status ?? "");
    setProjectId(config.projectId ?? "");
    setEmployeeId(config.employeeId ?? "");
    setDesignationId(config.designationId ?? "");
    toast.success(`Applied “${saved.name}”.`);
  }

  function resetFilters() {
    setStatus("");
    setProjectId("");
    setEmployeeId("");
    setDesignationId("");
  }

  const stats = data?.stats;
  const conflicts = React.useMemo(() => {
    if (!data) return [] as Array<{ message: string; employeeName: string; projectName: string }>;
    const assignmentMap = new Map(data.assignments.map((assignment) => [assignment.id, assignment]));
    const result: Array<{ message: string; employeeName: string; projectName: string }> = [];
    for (const [assignmentId, list] of Object.entries(data.conflicts)) {
      for (const conflict of list) {
        if (conflict.severity !== "error") continue;
        const assignment = assignmentMap.get(assignmentId);
        result.push({
          message: conflict.message,
          employeeName: assignment?.employeeName ?? "Team member",
          projectName: assignment?.projectName ?? conflict.projectName ?? "Production",
        });
      }
    }
    return result;
  }, [data]);

  const activeFilterCount = [status, projectId, employeeId, designationId].filter(Boolean).length;
  const teamCount = lookups?.employees.length ?? 0;
  const activeProjectCount = lookups?.projects.filter((project) => !project.archivedAt).length ?? 0;
  const showSetup = !!lookups && (teamCount === 0 || activeProjectCount === 0);
  const readyToSchedule = teamCount > 0 && activeProjectCount > 0;

  return (
    <div className="flex flex-col gap-3">
      <PageHeader
        eyebrow="Team schedule"
        title="Production Calendar"
        description="Your production managers, coordinators and project leads in one view. Drag a bar to move or resize it — every change is recorded."
        actions={
          <>
            <Link
              href="/guide"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              <BookOpen className="h-3.5 w-3.5" /> How to use
            </Link>
            {can(user, "assignments.create") ? (
              <Button
                size="sm"
                onClick={() => {
                  setDefaultProject(projectId || undefined);
                  setCreateOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" /> Schedule someone
              </Button>
            ) : null}
          </>
        }
      />

      {showSetup ? (
        <Card className="border-indigo-100 bg-gradient-to-r from-indigo-50/80 via-white to-white p-4">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-indigo-600">
                <BookOpen className="h-3.5 w-3.5" /> Get set up in 3 steps
              </div>
              <p className="mt-1 text-sm text-slate-600">
                The workspace is empty on purpose. Add your team, create a production, then place people on the
                calendar.
              </p>
            </div>
            <Link href="/guide" className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700 hover:underline">
              Open the guide <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="mt-3 grid gap-2 md:grid-cols-3">
            <SetupStep
              index={1}
              done={teamCount > 0}
              title="Add your team"
              description="Project managers, production managers and coordinators."
              href="/team?new=1"
              action={teamCount > 0 ? "View team" : "Add team member"}
            />
            <SetupStep
              index={2}
              done={activeProjectCount > 0}
              title="Create a production"
              description="Give it a name, dates and a status."
              href="/projects?new=1"
              action={activeProjectCount > 0 ? "View projects" : "New project"}
            />
            <SetupStep
              index={3}
              done={readyToSchedule && (data?.assignments.length ?? 0) > 0}
              title="Schedule someone"
              description="Pick a person, a project and the dates they are needed."
              onAction={readyToSchedule ? () => setCreateOpen(true) : undefined}
              action={readyToSchedule ? "Schedule someone" : "Waiting for steps 1–2"}
            />
          </div>
        </Card>
      ) : null}

      {stats ? (
        <div className="grid grid-cols-2 gap-2.5 md:grid-cols-5">
          <MiniStat label="Productions" value={stats.activeProjects} accent="indigo" />
          <MiniStat label="Assignments" value={stats.assignments} accent="sky" />
          <MiniStat label="Team booked" value={stats.peopleBooked} accent="emerald" />
          <MiniStat
            label="Conflicts"
            value={stats.conflicts}
            accent={stats.conflicts ? "rose" : "emerald"}
          />
          <MiniStat label="Open roles" value={stats.gaps} accent={stats.gaps ? "amber" : "emerald"} />
        </div>
      ) : null}

      <Card className="p-2.5">
        <div className="flex flex-col gap-2 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            <Button variant="outline" size="icon-sm" onClick={() => setAnchor((value) => shift(view, value, -1))}>
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <Button variant="outline" size="sm" onClick={() => setAnchor(todayDateOnly())}>
              Today
            </Button>
            <Button variant="outline" size="icon-sm" onClick={() => setAnchor((value) => shift(view, value, 1))}>
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
            <div className="ml-1 flex items-center gap-1.5">
              <CalendarDays className="h-4 w-4 text-indigo-500" />
              <span className="text-[13px] font-semibold text-slate-800">{periodLabel(view, anchor)}</span>
              {isFetching ? <Spinner /> : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex items-center rounded-lg border border-slate-200 bg-white p-0.5 shadow-sm">
              {VIEWS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setView(option.value)}
                  className={cn(
                    "rounded-md px-2 py-1 text-[11px] font-medium transition-colors",
                    view === option.value
                      ? "bg-slate-900 text-white dark:bg-indigo-500"
                      : "text-slate-500 hover:bg-slate-100 hover:text-slate-800",
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>

            <Button
              variant={activeFilterCount ? "default" : "outline"}
              size="sm"
              onClick={() => setFiltersOpen((value) => !value)}
            >
              <Filter className="h-3.5 w-3.5" /> Filters
              {activeFilterCount ? (
                <span className="ml-0.5 rounded-full bg-white/20 px-1 text-[10px] font-semibold">
                  {activeFilterCount}
                </span>
              ) : null}
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm">
                  <Save className="h-3.5 w-3.5" /> Views
                  {savedViews.length ? (
                    <span className="rounded-full bg-slate-100 px-1 text-[10px] font-semibold text-slate-500">
                      {savedViews.length}
                    </span>
                  ) : null}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuLabel>Saved calendar views</DropdownMenuLabel>
                {savedViews.length === 0 ? (
                  <p className="px-2 py-2 text-[11px] text-slate-500">No saved views yet.</p>
                ) : (
                  savedViews.map((saved) => (
                    <DropdownMenuItem
                      key={saved.id}
                      onSelect={(event) => {
                        event.preventDefault();
                        applyView(saved);
                      }}
                      className="flex items-center justify-between"
                    >
                      <span className="truncate">{saved.name}</span>
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          removeView.mutate(saved.id);
                        }}
                        className="ml-2 rounded p-0.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        aria-label={`Delete ${saved.name}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </DropdownMenuItem>
                  ))
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => setSaveOpen(true)}>
                  <Save className="h-4 w-4" /> Save current view…
                </DropdownMenuItem>
                {activeFilterCount ? (
                  <DropdownMenuItem onSelect={resetFilters}>
                    <RotateCcw className="h-4 w-4" /> Reset filters
                  </DropdownMenuItem>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {filtersOpen ? (
          <div className="mt-2.5 flex flex-wrap items-end gap-2 border-t border-slate-100 pt-2.5">
            <label className="flex flex-col gap-1">
              <span className="text-[10px] font-medium uppercase tracking-wide text-slate-400">Status</span>
              <Select value={status} onChange={(event) => setStatus(event.target.value)} className="h-8 w-40 text-xs">
                <option value="">All statuses</option>
                {PROJECT_STATUSES.map((value) => (
                  <option key={value} value={value}>
                    {PROJECT_STATUS_META[value].label}
                  </option>
                ))}
              </Select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] font-medium uppercase tracking-wide text-slate-400">Project</span>
              <Select
                value={projectId}
                onChange={(event) => setProjectId(event.target.value)}
                className="h-8 w-52 text-xs"
              >
                <option value="">All projects</option>
                {lookups?.projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.projectCode} · {project.name}
                  </option>
                ))}
              </Select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] font-medium uppercase tracking-wide text-slate-400">Team member</span>
              <Select
                value={employeeId}
                onChange={(event) => setEmployeeId(event.target.value)}
                className="h-8 w-44 text-xs"
              >
                <option value="">Everyone</option>
                {lookups?.employees.map((employee) => (
                  <option key={employee.id} value={employee.id}>
                    {employee.name}
                  </option>
                ))}
              </Select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] font-medium uppercase tracking-wide text-slate-400">Designation</span>
              <Select
                value={designationId}
                onChange={(event) => setDesignationId(event.target.value)}
                className="h-8 w-44 text-xs"
              >
                <option value="">All designations</option>
                {lookups?.designations.map((designation) => (
                  <option key={designation.id} value={designation.id}>
                    {designation.name}
                  </option>
                ))}
              </Select>
            </label>
            {activeFilterCount ? (
              <Button variant="ghost" size="sm" onClick={resetFilters}>
                Clear
              </Button>
            ) : null}
            <span className="ml-auto inline-flex items-center gap-1.5 text-[10px] text-slate-400">
              <Search className="h-3 w-3" /> {data ? `${data.assignments.length} assignments in view` : "Loading"}
            </span>
          </div>
        ) : null}
      </Card>

      {conflicts.length ? (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-2">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-semibold text-rose-800">
              {conflicts.length} scheduling conflict{conflicts.length === 1 ? "" : "s"} in this window
            </p>
            <div className="mt-0.5 flex flex-wrap gap-x-4 gap-y-0.5">
              {conflicts.slice(0, 4).map((conflict, index) => (
                <span key={index} className="text-[11px] text-rose-700/90">
                  {conflict.employeeName} — {conflict.message}
                </span>
              ))}
              {conflicts.length > 4 ? (
                <span className="text-[11px] font-medium text-rose-600">+{conflicts.length - 4} more</span>
              ) : null}
            </div>
          </div>
          <Link href="/history" className="shrink-0 text-[11px] font-medium text-rose-700 hover:underline">
            Review
          </Link>
        </div>
      ) : null}

      {isError ? (
        <Card className="p-6 text-sm text-rose-600">
          Failed to load the calendar.{" "}
          <button className="font-medium underline" onClick={() => refetch()}>
            Retry
          </button>
        </Card>
      ) : isLoading || !data ? (
        <SkeletonRegion label="Loading calendar">
          <CalendarSkeleton />
        </SkeletonRegion>
      ) : (
        <>
          {view === "month" ? (
            <CalendarMonthView
              anchor={anchor}
              data={data}
              canDrag={canDrag}
              onMove={(assignment, start, end) =>
                moveAssignment(assignment, start, end, "Rescheduled from the production calendar.")
              }
              onSelectDay={(day) => {
                setAnchor(day);
                setView("day");
              }}
            />
          ) : null}

          {view === "week" ? (
            <CalendarWeekView
              data={data}
              canDrag={canDrag}
              onMove={(assignment, start, end) =>
                moveAssignment(assignment, start, end, "Rescheduled from the production calendar.")
              }
            />
          ) : null}

          {view === "day" ? <CalendarDayView data={data} canDrag={canDrag} /> : null}

          {view === "year" ? (
            <CalendarYearView
              anchor={anchor}
              data={data}
              onSelectMonth={(day) => {
                setAnchor(day);
                setView("month");
              }}
            />
          ) : null}

          {view === "timeline" ? (
            <CalendarTimelineView data={data} onOpenProject={(id) => window.location.assign(`/projects/${id}`)} />
          ) : null}

          {view === "resources" ? (
            <CalendarResourcesView
              data={data}
              canEdit={canDrag}
              onResize={(assignment, start, end) =>
                moveAssignment(assignment, start, end, "Adjusted allocation dates from the team view.")
              }
            />
          ) : null}

          {view === "month" || view === "week" ? <CalendarAgenda data={data} /> : null}

          {view === "month" || view === "week" ? (
            <p className="text-[10px] text-slate-400 lg:hidden">
              Tip: use the agenda list on small screens, or rotate for the full grid. Drag &amp; drop requires a
              pointer device.
            </p>
          ) : null}
        </>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>New assignment</DialogTitle>
            <DialogDescription>Conflicts are checked against availability and existing allocations in real time.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <AssignmentForm
              defaultProjectId={defaultProject}
              defaultEmployeeId={employeeId || undefined}
              defaultDesignationId={designationId || undefined}
              onCancel={() => setCreateOpen(false)}
              onSuccess={() => {
                setCreateOpen(false);
                toast.success("Assignment created.");
                invalidateCalendar(queryClient);
              }}
            />
          </DialogBody>
        </DialogContent>
      </Dialog>

      <Dialog open={saveOpen} onOpenChange={setSaveOpen}>
        <DialogContent size="sm">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (!viewName.trim()) return;
              saveView.mutate();
            }}
          >
            <DialogHeader>
              <DialogTitle>Save calendar view</DialogTitle>
              <DialogDescription>
                Store the current view and filters so you can return to this exact schedule in one click.
              </DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-3">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-slate-700">View name</span>
                <Input
                  value={viewName}
                  onChange={(event) => setViewName(event.target.value)}
                  placeholder="e.g. September show week"
                  autoFocus
                />
              </label>
              <label className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700">
                Share with the team
                <Switch checked={shared} onCheckedChange={setShared} />
              </label>
            </DialogBody>
            <div className="flex justify-end gap-2 px-5 pb-5">
              <Button type="button" variant="outline" onClick={() => setSaveOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saveView.isPending || !viewName.trim()}>
                {saveView.isPending ? "Saving…" : "Save view"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function SetupStep({
  index,
  done,
  title,
  description,
  href,
  action,
  onAction,
}: {
  index: number;
  done: boolean;
  title: string;
  description: string;
  href?: string;
  action: string;
  onAction?: () => void;
}) {
  const inner = (
    <div
      className={cn(
        "flex h-full items-start gap-2.5 rounded-lg border p-2.5 transition-colors",
        done ? "border-emerald-200 bg-emerald-50/50" : "border-slate-200 bg-white hover:border-indigo-200",
      )}
    >
      <span
        className={cn(
          "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold",
          done ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600",
        )}
      >
        {done ? <CheckCircle2 className="h-3.5 w-3.5" /> : index}
      </span>
      <div className="min-w-0">
        <div className={cn("text-[12px] font-semibold", done ? "text-emerald-800" : "text-slate-800")}>{title}</div>
        <p className="mt-0.5 text-[11px] leading-snug text-slate-500">{description}</p>
        <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-indigo-700">
          {action} <ArrowRight className="h-3 w-3" />
        </span>
      </div>
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="block h-full">
        {inner}
      </Link>
    );
  }
  if (onAction) {
    return (
      <button type="button" onClick={onAction} className="block h-full w-full text-left">
        {inner}
      </button>
    );
  }
  return <div className="h-full opacity-60">{inner}</div>;
}

function MiniStat({
  label,
  value,
  accent,
}: {
  label: string;
  value: number;
  accent: "indigo" | "sky" | "emerald" | "rose" | "amber";
}) {
  const styles: Record<string, string> = {
    indigo: "bg-indigo-50 text-indigo-700 ring-indigo-100",
    sky: "bg-sky-50 text-sky-700 ring-sky-100",
    emerald: "bg-emerald-50 text-emerald-700 ring-emerald-100",
    rose: "bg-rose-50 text-rose-700 ring-rose-100",
    amber: "bg-amber-50 text-amber-700 ring-amber-100",
  };
  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm">
      <span className={cn("flex h-8 w-8 items-center justify-center rounded-lg text-sm font-bold ring-1 ring-inset", styles[accent])}>
        {value}
      </span>
      <span className="text-[11px] font-medium leading-tight text-slate-500">{label}</span>
    </div>
  );
}

function invalidateCalendar(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: ["calendar"] });
  queryClient.invalidateQueries({ queryKey: ["assignments"] });
  queryClient.invalidateQueries({ queryKey: ["history"] });
  queryClient.invalidateQueries({ queryKey: ["projects"] });
  queryClient.invalidateQueries({ queryKey: ["employees"] });
  queryClient.invalidateQueries({ queryKey: queryKeys.overview });
  queryClient.invalidateQueries({ queryKey: ["project"] });
}
