"use client";

import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Layers,
  Plus,
  Search,
  SlidersHorizontal,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/controls";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState, PageHeader, Spinner } from "@/components/ui/layout-bits";
import { ExportLink } from "@/components/export-buttons";
import { AssignmentTable } from "@/components/assignments/assignment-table";
import { ReplaceTeamDialog } from "@/components/assignments/replace-team-dialog";
import { AssignmentForm } from "@/components/forms/assignment-form";
import { ReasonDialog } from "@/components/dialogs/confirm-dialog";
import { useAssignments, useLookups } from "@/lib/queries";
import { apiFetch, ApiError, queryKeys } from "@/lib/client";
import { useSession } from "@/components/shell/session";
import { can } from "@/components/shell/nav-config";
import { ASSIGNMENT_STATUSES, ASSIGNMENT_STATUS_META } from "@/lib/constants";
import { addDaysOnly, todayDateOnly } from "@/lib/dates";
import type { AssignmentRow } from "@/lib/types";

const PAGE_SIZE = 25;

export default function AssignmentsPage() {
  const user = useSession();
  const queryClient = useQueryClient();
  const { data: lookups } = useLookups();
  const [search, setSearch] = React.useState("");
  const [debounced, setDebounced] = React.useState("");
  const [projectId, setProjectId] = React.useState("");
  const [employeeId, setEmployeeId] = React.useState("");
  const [designationId, setDesignationId] = React.useState("");
  const [status, setStatus] = React.useState("");
  const [from, setFrom] = React.useState("");
  const [to, setTo] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [bulkOpen, setBulkOpen] = React.useState(false);
  const [editTarget, setEditTarget] = React.useState<AssignmentRow | null>(null);
  const [replaceTarget, setReplaceTarget] = React.useState<AssignmentRow | null>(null);
  const [cancelTarget, setCancelTarget] = React.useState<AssignmentRow | null>(null);
  const handledQuery = React.useRef(false);

  React.useEffect(() => {
    const timer = setTimeout(() => setDebounced(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  React.useEffect(() => {
    if (handledQuery.current) return;
    if (new URLSearchParams(window.location.search).get("new") === "1") {
      setCreateOpen(true);
      handledQuery.current = true;
    }
  }, []);

  const filters = React.useMemo(
    () => ({
      q: debounced || undefined,
      projectId: projectId || undefined,
      employeeId: employeeId || undefined,
      designationId: designationId || undefined,
      status: status || undefined,
      from: from || undefined,
      to: to || undefined,
      page,
      pageSize: PAGE_SIZE,
    }),
    [debounced, projectId, employeeId, designationId, status, from, to, page],
  );

  const { data, isLoading, isFetching, isError, refetch } = useAssignments(filters);

  const cancelMutation = useMutation({
    mutationFn: (payload: { id: string; reason: string }) =>
      apiFetch(`/api/assignments/${payload.id}`, { method: "DELETE", body: { reason: payload.reason } }),
    onSuccess: () => {
      toast.success("Team member removed. The change is recorded in history.");
      invalidateAssignments(queryClient);
      setCancelTarget(null);
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Unable to cancel assignment."),
  });

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = data?.totalPages ?? 1;
  const hasFilters = !!(debounced || projectId || employeeId || designationId || status || from || to);

  function clearFilters() {
    setSearch("");
    setProjectId("");
    setEmployeeId("");
    setDesignationId("");
    setStatus("");
    setFrom("");
    setTo("");
    setPage(1);
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="People & scheduling"
        title="Assignments"
        description="Every team allocation across all productions, with live conflict detection and full change tracking."
        actions={
          <>
            {projectId ? (
              <Button variant="outline" size="sm" onClick={() => window.print()}>
                Print view
              </Button>
            ) : null}
            {can(user, "exports.run") ? <ExportLink href="/api/export/assignments" label="Export" /> : null}
            {can(user, "assignments.create") ? (
              <>
                <Button variant="outline" size="sm" onClick={() => setBulkOpen(true)}>
                  <Layers className="h-3.5 w-3.5" /> Bulk assign
                </Button>
                <Button size="sm" onClick={() => setCreateOpen(true)}>
                  <Plus className="h-3.5 w-3.5" /> New assignment
                </Button>
              </>
            ) : null}
          </>
        }
      />

      <Card className="p-3">
        <div className="flex flex-col gap-2">
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Search team, projects or notes…"
                className="pl-9"
              />
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:flex">
              <Select
                value={projectId}
                onChange={(event) => {
                  setProjectId(event.target.value);
                  setPage(1);
                }}
                className="lg:w-52"
              >
                <option value="">All projects</option>
                {lookups?.projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.projectCode} · {project.name}
                  </option>
                ))}
              </Select>
              <Select
                value={employeeId}
                onChange={(event) => {
                  setEmployeeId(event.target.value);
                  setPage(1);
                }}
                className="lg:w-44"
              >
                <option value="">Everyone</option>
                {lookups?.employees.map((employee) => (
                  <option key={employee.id} value={employee.id}>
                    {employee.name}
                  </option>
                ))}
              </Select>
              <Select
                value={designationId}
                onChange={(event) => {
                  setDesignationId(event.target.value);
                  setPage(1);
                }}
                className="lg:w-40"
              >
                <option value="">All designations</option>
                {lookups?.designations.map((designation) => (
                  <option key={designation.id} value={designation.id}>
                    {designation.name}
                  </option>
                ))}
              </Select>
              <Select
                value={status}
                onChange={(event) => {
                  setStatus(event.target.value);
                  setPage(1);
                }}
                className="lg:w-36"
              >
                <option value="">Any status</option>
                {ASSIGNMENT_STATUSES.map((value) => (
                  <option key={value} value={value}>
                    {ASSIGNMENT_STATUS_META[value].label}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5">
            <CalendarRange className="h-3.5 w-3.5 text-slate-400" />
            <span className="text-[11px] font-medium text-slate-500">Overlapping window</span>
            <Input
              type="date"
              value={from}
              onChange={(event) => {
                setFrom(event.target.value);
                setPage(1);
              }}
              className="h-7 w-[150px] text-[11px]"
            />
            <span className="text-[11px] text-slate-400">to</span>
            <Input
              type="date"
              value={to}
              onChange={(event) => {
                setTo(event.target.value);
                setPage(1);
              }}
              className="h-7 w-[150px] text-[11px]"
            />
            <button
              type="button"
              onClick={() => {
                const today = todayDateOnly();
                setFrom(today);
                setTo(addDaysOnly(today, 30));
                setPage(1);
              }}
              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
            >
              Next 30 days
            </button>
            {hasFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="text-[11px] font-medium text-indigo-600 hover:text-indigo-700"
              >
                Clear all
              </button>
            ) : null}
            <span className="ml-auto flex items-center gap-2 text-[11px] text-slate-500">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              {isFetching && !isLoading ? <Spinner /> : null}
              {total} allocation{total === 1 ? "" : "s"}
            </span>
          </div>
        </div>
      </Card>

      {isError ? (
        <Card className="p-6 text-sm text-rose-600">
          Failed to load assignments.{" "}
          <button className="font-medium underline" onClick={() => refetch()}>
            Retry
          </button>
        </Card>
      ) : isLoading ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 8 }).map((_, index) => (
            <div key={index} className="pf-pulse h-14 rounded-xl bg-slate-100" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <Card className="p-4">
          <EmptyState
            icon={<ClipboardList />}
            title="No assignments found"
            description={
              hasFilters
                ? "Adjust or clear the filters to see more allocations."
                : "Schedule team members on a production to start building the calendar."
            }
            action={
              hasFilters ? (
                <Button size="sm" variant="outline" onClick={clearFilters}>
                  Clear filters
                </Button>
              ) : can(user, "assignments.create") ? (
                <Button size="sm" onClick={() => setCreateOpen(true)}>
                  <Plus className="h-3.5 w-3.5" /> New assignment
                </Button>
              ) : null
            }
          />
        </Card>
      ) : (
        <Card className="p-4">
          <AssignmentTable
            items={items}
            showProject
            onEdit={can(user, "assignments.update") ? (assignment) => setEditTarget(assignment) : undefined}
            onReplace={can(user, "assignments.update") ? (assignment) => setReplaceTarget(assignment) : undefined}
            onCancel={can(user, "assignments.delete") ? (assignment) => setCancelTarget(assignment) : undefined}
          />
        </Card>
      )}

      {totalPages > 1 ? (
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>
            Page {page} of {totalPages} · {total} allocations
          </span>
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon-sm" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              disabled={page >= totalPages}
              onClick={() => setPage((value) => value + 1)}
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      ) : null}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>New assignment</DialogTitle>
            <DialogDescription>
              Conflicts are checked live. Overrides require an authorised reason and are permanently recorded.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <AssignmentForm
              onCancel={() => setCreateOpen(false)}
              onSuccess={() => {
                setCreateOpen(false);
                toast.success("Assignment created.");
                invalidateAssignments(queryClient);
              }}
            />
          </DialogBody>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editTarget} onOpenChange={(open) => !open && setEditTarget(null)}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>Edit assignment</DialogTitle>
            <DialogDescription>The previous values are kept in the immutable history.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            {editTarget ? (
              <AssignmentForm
                assignment={editTarget}
                onCancel={() => setEditTarget(null)}
                onSuccess={() => {
                  setEditTarget(null);
                  toast.success("Assignment updated.");
                  invalidateAssignments(queryClient);
                }}
              />
            ) : null}
          </DialogBody>
        </DialogContent>
      </Dialog>

      <BulkAssignDialog
        open={bulkOpen}
        onOpenChange={setBulkOpen}
        defaultProjectId={projectId}
        onDone={() => {
          setBulkOpen(false);
          invalidateAssignments(queryClient);
        }}
      />

      <ReplaceTeamDialog
        assignment={replaceTarget}
        onOpenChange={(open) => !open && setReplaceTarget(null)}
        onDone={() => {
          setReplaceTarget(null);
          invalidateAssignments(queryClient);
        }}
      />

      <ReasonDialog
        open={!!cancelTarget}
        onOpenChange={(open) => !open && setCancelTarget(null)}
        title="Cancel this assignment?"
        description={
          cancelTarget
            ? `${cancelTarget.employeeName} will be released from ${cancelTarget.projectName}. The allocation and this cancellation stay in history permanently.`
            : undefined
        }
        confirmLabel="Cancel assignment"
        destructive
        pending={cancelMutation.isPending}
        onConfirm={(reason) => cancelTarget && cancelMutation.mutate({ id: cancelTarget.id, reason })}
      />
    </div>
  );
}

function BulkAssignDialog({
  open,
  onOpenChange,
  defaultProjectId,
  onDone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultProjectId?: string;
  onDone: () => void;
}) {
  const { data: lookups } = useLookups();
  const [projectId, setProjectId] = React.useState(defaultProjectId ?? "");
  const [designationId, setDesignationId] = React.useState("");
  const [startDate, setStartDate] = React.useState(todayDateOnly());
  const [endDate, setEndDate] = React.useState(addDaysOnly(todayDateOnly(), 2));
  const [selected, setSelected] = React.useState<string[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [search, setSearch] = React.useState("");
  const [override, setOverride] = React.useState(false);
  const [overrideReason, setOverrideReason] = React.useState("");

  React.useEffect(() => {
    if (open) {
      setProjectId(defaultProjectId ?? "");
      setStartDate(todayDateOnly());
      setEndDate(addDaysOnly(todayDateOnly(), 2));
      setSelected([]);
      setError(null);
      setSearch("");
      setOverride(false);
      setOverrideReason("");
    }
  }, [open, defaultProjectId]);

  const candidates = (lookups?.employees ?? []).filter((employee) => {
    if (!search.trim()) return true;
    const term = search.trim().toLowerCase();
    return (
      employee.name.toLowerCase().includes(term) ||
      employee.designationName.toLowerCase().includes(term) ||
      employee.employeeCode.toLowerCase().includes(term)
    );
  });

  const mutation = useMutation({
    mutationFn: () =>
      apiFetch("/api/assignments/bulk", {
        method: "POST",
        body: {
          projectId,
          employeeIds: selected,
          designationId,
          startDate,
          endDate,
          status: "planned",
          overrideConflicts: override,
          overrideReason: override ? overrideReason : null,
        },
      }),
    onSuccess: () => {
      toast.success(`${selected.length} team member${selected.length === 1 ? "" : "s"} scheduled.`);
      onDone();
    },
    onError: (caught) => {
      if (caught instanceof ApiError) {
        setError(caught.message);
      } else setError("Unable to create the bulk allocation.");
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setError(null);
            if (!projectId) return setError("Select a project.");
            if (!designationId) return setError("Select the role for this allocation.");
            if (!selected.length) return setError("Select at least one team member.");
            if (startDate > endDate) return setError("End date must be on or after the start date.");
            if (override && overrideReason.trim().length < 10)
              return setError("Explain the conflict override (at least 10 characters).");
            mutation.mutate();
          }}
        >
          <DialogHeader>
            <DialogTitle>Bulk assign team</DialogTitle>
            <DialogDescription>
              Allocate several people to the same project, role and date range in one pass.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-slate-700">
                  Project <span className="text-rose-500">*</span>
                </span>
                <Select value={projectId} onChange={(event) => setProjectId(event.target.value)}>
                  <option value="">Select project</option>
                  {(lookups?.projects ?? [])
                    .filter((project) => !project.archivedAt)
                    .map((project) => (
                      <option key={project.id} value={project.id}>
                        {project.projectCode} · {project.name}
                      </option>
                    ))}
                </Select>
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-slate-700">
                  Role on project <span className="text-rose-500">*</span>
                </span>
                <Select value={designationId} onChange={(event) => setDesignationId(event.target.value)}>
                  <option value="">Select designation</option>
                  {lookups?.designations.map((designation) => (
                    <option key={designation.id} value={designation.id}>
                      {designation.name}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-slate-700">From</span>
                <Input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-slate-700">To</span>
                <Input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} />
              </label>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <Users className="h-3.5 w-3.5" /> team ({selected.length} selected)
                </span>
                <div className="relative w-56">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <Input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Filter team members…"
                    className="h-7 pl-8 text-[11px]"
                  />
                </div>
              </div>
              <div className="pf-scroll grid max-h-52 grid-cols-1 gap-1 overflow-y-auto rounded-lg border border-slate-200 p-1.5 sm:grid-cols-2">
                {candidates.map((employee) => {
                  const checked = selected.includes(employee.id);
                  return (
                    <label
                      key={employee.id}
                      className={
                        "flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-xs " +
                        (checked ? "bg-indigo-50 text-indigo-800" : "text-slate-700 hover:bg-slate-50")
                      }
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={(value) =>
                          setSelected((current) =>
                            value ? [...current, employee.id] : current.filter((id) => id !== employee.id),
                          )
                        }
                      />
                      <span className="min-w-0 flex-1 truncate">{employee.name}</span>
                      <span className="shrink-0 text-[10px] text-slate-400">{employee.designationName}</span>
                    </label>
                  );
                })}
                {candidates.length === 0 ? (
                  <p className="col-span-full px-3 py-6 text-center text-xs text-slate-500">No team members match that filter.</p>
                ) : null}
              </div>
            </div>

            <label className="flex items-start gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700">
              <Checkbox checked={override} onCheckedChange={(value) => setOverride(!!value)} className="mt-0.5" />
              <span>
                Override conflicts
                <span className="mt-0.5 block text-[10px] text-slate-400">
                  Only use when the double-booking is intentional. Requires a written justification.
                </span>
              </span>
            </label>
            {override ? (
              <Input
                value={overrideReason}
                onChange={(event) => setOverrideReason(event.target.value)}
                placeholder="Reason for overriding conflicts (recorded in history)…"
                className="text-xs"
              />
            ) : null}

            {error ? (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-700">
                {error}
              </p>
            ) : null}
          </DialogBody>
          <div className="flex justify-end gap-2 px-5 pb-5">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Allocating…" : `Schedule ${selected.length || ""} team members`}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function invalidateAssignments(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: ["assignments"] });
  queryClient.invalidateQueries({ queryKey: ["calendar"] });
  queryClient.invalidateQueries({ queryKey: ["history"] });
  queryClient.invalidateQueries({ queryKey: ["employees"] });
  queryClient.invalidateQueries({ queryKey: ["projects"] });
  queryClient.invalidateQueries({ queryKey: queryKeys.overview });
  queryClient.invalidateQueries({ queryKey: ["project"] });
}
