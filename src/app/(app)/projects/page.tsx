"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Archive,
  ArchiveRestore,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  FolderKanban,
  MoreHorizontal,
  Pencil,
  Search,
  SlidersHorizontal,
  Trash2,
  Plus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import {
  EmptyState,
  PageHeader,
  SegmentedControl,
  Spinner,
  Td,
  Th,
  TableShell,
  Tr,
} from "@/components/ui/layout-bits";
import { Progress } from "@/components/ui/controls";
import { PriorityBadge, StatusBadge } from "@/components/status";
import { ExportLink } from "@/components/export-buttons";
import { ProjectForm } from "@/components/forms/project-form";
import { ConfirmDialog } from "@/components/dialogs/confirm-dialog";
import { Field } from "@/components/ui/input";
import { Switch } from "@/components/ui/controls";
import { useProjects } from "@/lib/queries";
import { apiFetch, ApiError, queryKeys } from "@/lib/client";
import { useSession } from "@/components/shell/session";
import { can } from "@/components/shell/nav-config";
import { formatDate } from "@/lib/dates";
import { PROJECT_STATUSES, PROJECT_STATUS_META, PROJECT_TYPES, PROJECT_TYPE_LABELS, PRIORITIES, PRIORITY_META } from "@/lib/constants";
import { percent } from "@/lib/utils";
import type { ProjectSummary } from "@/lib/types";

const PAGE_SIZE = 20;

export default function ProjectsPage() {
  const router = useRouter();
  const user = useSession();
  const queryClient = useQueryClient();
  const [search, setSearch] = React.useState("");
  const [debounced, setDebounced] = React.useState("");
  const [status, setStatus] = React.useState("");
  const [priority, setPriority] = React.useState("");
  const [type, setType] = React.useState("");
  const [archived, setArchived] = React.useState<"false" | "true" | "all">("false");
  const [sort, setSort] = React.useState<"startDate" | "name" | "status" | "createdAt">("startDate");
  const [dir, setDir] = React.useState<"asc" | "desc">("asc");
  const [page, setPage] = React.useState(1);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [duplicateTarget, setDuplicateTarget] = React.useState<ProjectSummary | null>(null);
  const [archiveTarget, setArchiveTarget] = React.useState<ProjectSummary | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<ProjectSummary | null>(null);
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
      status: status || undefined,
      priority: priority || undefined,
      type: type || undefined,
      archived,
      sort,
      dir,
      page,
      pageSize: PAGE_SIZE,
    }),
    [debounced, status, priority, type, archived, sort, dir, page],
  );

  const { data, isLoading, isFetching, isError, refetch } = useProjects(filters);

  const archiveMutation = useMutation({
    mutationFn: (project: ProjectSummary) =>
      apiFetch(`/api/projects/${project.id}/${project.archivedAt ? "restore" : "archive"}`, { method: "POST" }),
    onSuccess: (_result, project) => {
      toast.success(project.archivedAt ? "Project restored." : "Project archived.");
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      setArchiveTarget(null);
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Unable to update project."),
  });

  const deleteMutation = useMutation({
    mutationFn: (project: ProjectSummary) => apiFetch(`/api/projects/${project.id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success("Project deleted.");
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      setDeleteTarget(null);
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Unable to delete project."),
  });

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = data?.totalPages ?? 1;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Production pipeline"
        title="Projects"
        description="Every production, its timeline and staffing position. Open a project to schedule the team and review its history."
        actions={
          <>
            {can(user, "exports.run") ? <ExportLink href="/api/export/projects" label="Export" /> : null}
            {can(user, "projects.create") ? (
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> New project
              </Button>
            ) : null}
          </>
        }
      />

      <Card className="p-3">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Search projects, codes or clients…"
              className="pl-9"
            />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:flex lg:items-center">
            <Select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
              className="lg:w-40"
            >
              <option value="">All statuses</option>
              {PROJECT_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {PROJECT_STATUS_META[value].label}
                </option>
              ))}
            </Select>
            <Select
              value={priority}
              onChange={(event) => {
                setPriority(event.target.value);
                setPage(1);
              }}
              className="lg:w-32"
            >
              <option value="">Priority</option>
              {PRIORITIES.map((value) => (
                <option key={value} value={value}>
                  {PRIORITY_META[value].label}
                </option>
              ))}
            </Select>
            <Select
              value={type}
              onChange={(event) => {
                setType(event.target.value);
                setPage(1);
              }}
              className="lg:w-36"
            >
              <option value="">All types</option>
              {PROJECT_TYPES.map((value) => (
                <option key={value} value={value}>
                  {PROJECT_TYPE_LABELS[value]}
                </option>
              ))}
            </Select>
            <Select
              value={archived}
              onChange={(event) => {
                setArchived(event.target.value as "false" | "true" | "all");
                setPage(1);
              }}
              className="lg:w-32"
            >
              <option value="false">Active</option>
              <option value="true">Archived</option>
              <option value="all">All</option>
            </Select>
          </div>
        </div>
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
          <div className="flex items-center gap-2 text-[11px] text-slate-500">
            <SlidersHorizontal className="h-3.5 w-3.5" />
            {isFetching && !isLoading ? <Spinner /> : null}
            <span>
              {total} {total === 1 ? "project" : "projects"}
              {debounced ? ` matching “${debounced}”` : ""}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <SegmentedControl
              value={sort}
              onChange={(value) => setSort(value)}
              options={[
                { value: "startDate", label: "Start date" },
                { value: "name", label: "Name" },
                { value: "status", label: "Status" },
              ]}
            />
            <button
              type="button"
              onClick={() => setDir((value) => (value === "asc" ? "desc" : "asc"))}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
            >
              <ArrowUpDown className="h-3 w-3" /> {dir === "asc" ? "Asc" : "Desc"}
            </button>
          </div>
        </div>
      </Card>

      {isError ? (
        <Card className="p-6 text-sm text-rose-600">
          Failed to load projects.{" "}
          <button className="font-medium underline" onClick={() => refetch()}>
            Retry
          </button>
        </Card>
      ) : isLoading ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="pf-pulse h-14 rounded-xl bg-slate-100" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <Card className="p-4">
          <EmptyState
            icon={<FolderKanban />}
            title={archived === "true" ? "No archived projects" : "No projects found"}
            description={
              debounced || status || priority || type
                ? "Try clearing your filters or searching for something else."
                : "Create your first production to start building the master calendar."
            }
            action={
              can(user, "projects.create") ? (
                <Button size="sm" onClick={() => setCreateOpen(true)}>
                  <Plus className="h-3.5 w-3.5" /> New project
                </Button>
              ) : null
            }
          />
        </Card>
      ) : (
        <TableShell>
          <table className="w-full min-w-[900px] border-collapse">
            <thead>
              <tr>
                <Th>Project</Th>
                <Th>Status</Th>
                <Th>Timeline</Th>
                <Th>Staffing</Th>
                <Th>Priority</Th>
                <Th className="text-right">Actions</Th>
              </tr>
            </thead>
            <tbody>
              {items.map((project) => {
                const fill = percent(project.assignmentCount, project.requiredHeadcount || project.assignmentCount || 1);
                return (
                  <Tr key={project.id} className="cursor-pointer">
                    <Td>
                      <Link href={`/projects/${project.id}`} className="flex items-center gap-2.5">
                        <span
                          className="h-8 w-1 shrink-0 rounded-full"
                          style={{ backgroundColor: project.color ?? "#6366f1" }}
                        />
                        <span className="min-w-0">
                          <span className="flex items-center gap-2">
                            <span className="max-w-[280px] truncate font-medium text-slate-900">{project.name}</span>
                            {project.archivedAt ? (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-slate-500">
                                Archived
                              </span>
                            ) : null}
                          </span>
                          <span className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                            <span className="font-mono text-[10px] text-slate-400">{project.projectCode}</span>
                            <span>·</span>
                            <span className="truncate">{project.client?.name ?? "Internal"}</span>
                            {project.venue ? (
                              <>
                                <span>·</span>
                                <span className="truncate">{project.venue.name}</span>
                              </>
                            ) : null}
                          </span>
                        </span>
                      </Link>
                    </Td>
                    <Td>
                      <StatusBadge status={project.status} />
                    </Td>
                    <Td>
                      <div className="text-[12px] font-medium text-slate-700">
                        {formatDate(project.startDate, "dd MMM yy")} → {formatDate(project.endDate, "dd MMM yy")}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {project.showDate ? `Show ${formatDate(project.showDate, "dd MMM")}` : "No show date"}
                      </div>
                    </Td>
                    <Td>
                      <div className="w-36">
                        <div className="mb-1 flex items-center justify-between text-[10px] text-slate-500">
                          <span>
                            {project.assignmentCount}/{project.requiredHeadcount || "—"}
                          </span>
                          <span className={project.openPositions ? "font-medium text-amber-600" : "text-emerald-600"}>
                            {project.openPositions ? `${project.openPositions} open` : "Covered"}
                          </span>
                        </div>
                        <Progress
                          value={fill}
                          barClassName={project.openPositions ? "bg-amber-400" : "bg-emerald-500"}
                        />
                      </div>
                    </Td>
                    <Td>
                      <PriorityBadge priority={project.priority} />
                    </Td>
                    <Td className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button variant="ghost" size="icon-sm" onClick={() => router.push(`/projects/${project.id}`)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button
                              type="button"
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                              onClick={(event) => event.stopPropagation()}
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem asChild>
                              <Link href={`/projects/${project.id}`}>Open project</Link>
                            </DropdownMenuItem>
                            {can(user, "projects.create") ? (
                              <DropdownMenuItem onSelect={() => setDuplicateTarget(project)}>
                                <Copy className="h-4 w-4" /> Duplicate
                              </DropdownMenuItem>
                            ) : null}
                            {can(user, "projects.archive") ? (
                              <DropdownMenuItem onSelect={() => setArchiveTarget(project)}>
                                {project.archivedAt ? (
                                  <>
                                    <ArchiveRestore className="h-4 w-4" /> Restore
                                  </>
                                ) : (
                                  <>
                                    <Archive className="h-4 w-4" /> Archive
                                  </>
                                )}
                              </DropdownMenuItem>
                            ) : null}
                            {can(user, "projects.delete") ? (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem destructive onSelect={() => setDeleteTarget(project)}>
                                  <Trash2 className="h-4 w-4" /> Delete
                                </DropdownMenuItem>
                              </>
                            ) : null}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </table>
        </TableShell>
      )}

      {totalPages > 1 ? (
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>
            Page {page} of {totalPages} · {total} projects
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
            <DialogTitle>New production</DialogTitle>
            <DialogDescription>
              Set the timeline and shape of the production. Team members can be scheduled once it exists.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <ProjectForm
              onCancel={() => setCreateOpen(false)}
              onSuccess={(id) => {
                setCreateOpen(false);
                toast.success("Project created.");
                if (id) router.push(`/projects/${id}`);
              }}
            />
          </DialogBody>
        </DialogContent>
      </Dialog>

      <DuplicateDialog
        project={duplicateTarget}
        onOpenChange={(open) => !open && setDuplicateTarget(null)}
      />

      <ConfirmDialog
        open={!!archiveTarget}
        onOpenChange={(open) => !open && setArchiveTarget(null)}
        title={archiveTarget?.archivedAt ? "Restore project?" : "Archive project?"}
        description={
          archiveTarget?.archivedAt
            ? "The project will return to the active pipeline. History is preserved."
            : "The project is removed from the active pipeline but its assignments and history remain intact."
        }
        confirmLabel={archiveTarget?.archivedAt ? "Restore" : "Archive"}
        pending={archiveMutation.isPending}
        onConfirm={() => archiveTarget && archiveMutation.mutate(archiveTarget)}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete project permanently?"
        description="This removes the project, its assignments, milestones and change events. This cannot be undone — archive instead if you may need the record."
        confirmLabel="Delete project"
        destructive
        pending={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget)}
      />
    </div>
  );
}

function DuplicateDialog({
  project,
  onOpenChange,
}: {
  project: ProjectSummary | null;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [name, setName] = React.useState("");
  const [shiftDays, setShiftDays] = React.useState(0);
  const [includeAssignments, setIncludeAssignments] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (project) {
      setName(`${project.name} (copy)`);
      setShiftDays(0);
      setIncludeAssignments(false);
      setError(null);
    }
  }, [project]);

  const mutation = useMutation({
    mutationFn: () =>
      apiFetch<{ id: string }>(`/api/projects/${project?.id}/duplicate`, {
        method: "POST",
        body: { name, shiftDays, includeAssignments },
      }),
    onSuccess: (result) => {
      toast.success("Project duplicated.");
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      onOpenChange(false);
      if (result?.id) router.push(`/projects/${result.id}`);
    },
    onError: (caught) => setError(caught instanceof ApiError ? caught.message : "Unable to duplicate project."),
  });

  return (
    <Dialog open={!!project} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Duplicate production</DialogTitle>
          <DialogDescription>Clone the timeline, staffing requirements and milestones.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              setError(null);
              mutation.mutate();
            }}
            className="flex flex-col gap-3.5"
          >
            <Field label="New project name" required>
              <Input value={name} onChange={(event) => setName(event.target.value)} autoFocus />
            </Field>
            <Field label="Shift dates by (days)" hint="0 keeps the original dates.">
              <Input
                type="number"
                min={0}
                max={365}
                value={shiftDays}
                onChange={(event) => setShiftDays(Math.max(0, Number(event.target.value) || 0))}
              />
            </Field>
            <label className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2.5 text-xs text-slate-700">
              <span>
                Copy team assignments
                <span className="mt-0.5 block text-[10px] text-slate-400">
                  Conflicts are not auto-overridden; review staffing after cloning.
                </span>
              </span>
              <Switch checked={includeAssignments} onCheckedChange={setIncludeAssignments} />
            </label>
            {error ? <p className="text-xs text-rose-600">{error}</p> : null}
            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={mutation.isPending}>
                {mutation.isPending ? "Duplicating…" : "Duplicate"}
              </Button>
            </div>
          </form>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
