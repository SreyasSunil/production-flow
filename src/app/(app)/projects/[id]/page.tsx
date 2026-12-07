"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock,
  Download,
  Flag,
  FolderKanban,
  MapPin,
  MoreHorizontal,
  Pencil,
  Plus,
  Printer,
  Trash2,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Avatar, Progress, Skeleton, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/controls";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState, KeyValue, PageHeader, SectionHeader, StatCard } from "@/components/ui/layout-bits";
import { AssignmentStatusBadge, PriorityBadge, RoleChip, StatusBadge } from "@/components/status";
import { AssignmentTable } from "@/components/assignments/assignment-table";
import { ReplaceTeamDialog } from "@/components/assignments/replace-team-dialog";
import { HistoryTimeline } from "@/components/history-timeline";
import { ProjectForm } from "@/components/forms/project-form";
import { AssignmentForm } from "@/components/forms/assignment-form";
import { MilestoneForm } from "@/components/forms/milestone-form";
import { ConfirmDialog, ReasonDialog } from "@/components/dialogs/confirm-dialog";
import { useProject } from "@/lib/queries";
import { apiFetch, ApiError, queryKeys } from "@/lib/client";
import { useSession } from "@/components/shell/session";
import { can } from "@/components/shell/nav-config";
import { formatDate, formatRange, durationLabel, percentThrough } from "@/lib/dates";
import { PROJECT_TYPE_LABELS, MILESTONE_PHASE_META } from "@/lib/constants";
import { percent } from "@/lib/utils";
import type { AssignmentRow, Milestone } from "@/lib/types";

export default function ProjectDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id;
  const router = useRouter();
  const user = useSession();
  const queryClient = useQueryClient();
  const { data: project, isLoading, isError, refetch } = useProject(id);
  const [tab, setTab] = React.useState("overview");
  const [editOpen, setEditOpen] = React.useState(false);
  const [addTeamOpen, setAddTeamOpen] = React.useState(false);
  const [allocateDesignationId, setAllocateDesignationId] = React.useState<string | undefined>();
  const [editAssignment, setEditAssignment] = React.useState<AssignmentRow | null>(null);
  const [replaceTarget, setReplaceTarget] = React.useState<AssignmentRow | null>(null);
  const [cancelTarget, setCancelTarget] = React.useState<AssignmentRow | null>(null);
  const [milestoneTarget, setMilestoneTarget] = React.useState<Milestone | "new" | null>(null);
  const [deleteOpen, setDeleteOpen] = React.useState(false);

  const archiveMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/api/projects/${id}/${project?.archivedAt ? "restore" : "archive"}`, { method: "POST" }),
    onSuccess: () => {
      toast.success(project?.archivedAt ? "Project restored." : "Project archived.");
      queryClient.invalidateQueries({ queryKey: queryKeys.project(id ?? "") });
      queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Unable to update project."),
  });

  const deleteMutation = useMutation({
    mutationFn: () => apiFetch(`/api/projects/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success("Project deleted.");
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      router.replace("/projects");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Unable to delete project."),
  });

  const cancelMutation = useMutation({
    mutationFn: (payload: { assignmentId: string; reason: string }) =>
      apiFetch(`/api/assignments/${payload.assignmentId}`, { method: "DELETE", body: { reason: payload.reason } }),
    onSuccess: () => {
      toast.success("Team member removed. The change is recorded in history.");
      invalidateAssignmentData(queryClient, id);
      setCancelTarget(null);
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Unable to remove assignment."),
  });

  if (isLoading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-16" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-24" />
          ))}
        </div>
        <Skeleton className="h-72" />
      </div>
    );
  }

  if (isError || !project) {
    return (
      <Card className="p-6">
        <div className="flex items-center justify-between">
          <p className="text-sm text-rose-600">This project could not be loaded.</p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              Retry
            </Button>
            <Link href="/projects">
              <Button variant="outline" size="sm">
                Back to projects
              </Button>
            </Link>
          </div>
        </div>
      </Card>
    );
  }

  const activeAssignments = project.assignments.filter((item) => item.status !== "cancelled");
  const fill = percent(project.assignmentCount, project.requiredHeadcount || project.assignmentCount || 1);
  const through = percentThrough(project.startDate, project.endDate);

  const phases = [
    { label: "Load-in", date: project.loadInDate },
    { label: "Setup", date: project.setupDate },
    { label: "Rehearsal", date: project.rehearsalDate },
    { label: "Show", date: project.showDate },
    { label: "Strike", date: project.strikeDate },
    { label: "Load-out", date: project.loadOutDate },
  ].filter((phase) => phase.date);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <Link
          href="/projects"
          className="mb-2 inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 transition-colors hover:text-slate-800"
        >
          <ArrowLeft className="h-3 w-3" /> All projects
        </Link>
        <PageHeader
          eyebrow={
            <span className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11px] text-slate-400">{project.projectCode}</span>
              <StatusBadge status={project.status} />
              <PriorityBadge priority={project.priority} />
              {project.archivedAt ? (
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-slate-500 ring-1 ring-inset ring-slate-200">
                  Archived
                </span>
              ) : null}
            </span>
          }
          title={
            <span className="flex items-center gap-3">
              <span
                className="inline-block h-6 w-1.5 shrink-0 rounded-full align-middle"
                style={{ backgroundColor: project.color ?? "#6366f1" }}
              />
              {project.name}
            </span>
          }
          description={
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
              <span className="font-medium text-slate-600">
                {formatRange(project.startDate, project.endDate)}
              </span>
              <span>· {durationLabel(project.startDate, project.endDate)}</span>
              {project.client ? <span>· {project.client.name}</span> : null}
              {project.venue ? (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3 w-3" /> {project.venue.name}
                  {project.venue.city ? `, ${project.venue.city}` : ""}
                </span>
              ) : null}
            </span>
          }
          actions={
            <>
              <Button variant="outline" size="sm" onClick={() => window.print()} className="hidden sm:inline-flex">
                <Printer className="h-3.5 w-3.5" /> Print
              </Button>
              {can(user, "exports.run") ? (
                <a
                  href="/api/export/assignments"
                  className="hidden text-[11px] sm:inline-flex"
                  aria-label="Export assignments"
                >
                  <span className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50">
                    <Download className="h-3.5 w-3.5" /> Export
                  </span>
                </a>
              ) : null}
              {project.canManage ? (
                <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
                  <Pencil className="h-3.5 w-3.5" /> Edit
                </Button>
              ) : null}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="icon-sm" aria-label="More project actions">
                    <MoreHorizontal className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem asChild>
                    <Link href={`/calendar?project=${project.id}`}>
                      <CalendarDays className="h-4 w-4" /> View on calendar
                    </Link>
                  </DropdownMenuItem>
                  {can(user, "projects.archive") ? (
                    <DropdownMenuItem onSelect={() => archiveMutation.mutate()}>
                      {project.archivedAt ? (
                        <>
                          <ArchiveRestore className="h-4 w-4" /> Restore project
                        </>
                      ) : (
                        <>
                          <Archive className="h-4 w-4" /> Archive project
                        </>
                      )}
                    </DropdownMenuItem>
                  ) : null}
                  {can(user, "projects.delete") ? (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem destructive onSelect={() => setDeleteOpen(true)}>
                        <Trash2 className="h-4 w-4" /> Delete project
                      </DropdownMenuItem>
                    </>
                  ) : null}
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          }
        />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Team assigned"
          value={`${project.assignmentCount}${project.requiredHeadcount ? ` / ${project.requiredHeadcount}` : ""}`}
          hint={`${fill}% of requirement filled`}
          icon={<Users />}
          accent="indigo"
        />
        <StatCard
          label="Open positions"
          value={project.openPositions}
          hint={project.openPositions ? "Recruiting required" : "Fully staffed"}
          icon={<ClipboardList />}
          accent={project.openPositions ? "amber" : "emerald"}
        />
        <StatCard
          label="Milestones"
          value={project.milestoneCount}
          hint={project.showDate ? `Show ${formatDate(project.showDate, "dd MMM")}` : "No show date"}
          icon={<Flag />}
          accent="violet"
        />
        <StatCard
          label="Timeline progress"
          value={`${through}%`}
          hint={through >= 100 ? "Production period complete" : "Elapsed to today"}
          icon={<Clock />}
          accent="sky"
        />
      </div>

      <Tabs value={tab} onValueChange={setTab} className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <TabsList className="overflow-x-auto">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="team">
              Team <span className="text-[10px] opacity-70">{activeAssignments.length}</span>
            </TabsTrigger>
            <TabsTrigger value="staffing">Staffing</TabsTrigger>
            <TabsTrigger value="milestones">
              Milestones <span className="text-[10px] opacity-70">{project.milestones.length}</span>
            </TabsTrigger>
            <TabsTrigger value="history">History</TabsTrigger>
          </TabsList>
          {can(user, "assignments.create") && !project.archivedAt ? (
            <Button
              size="sm"
              onClick={() => {
                setAllocateDesignationId(undefined);
                setAddTeamOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" /> Schedule team
            </Button>
          ) : null}
        </div>

        <TabsContent value="overview" className="flex flex-col gap-4">
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Production brief</CardTitle>
                <CardDescription>Scope, staging notes and internal handover information</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <div>
                  <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Description
                  </div>
                  <p className="whitespace-pre-line text-[13px] leading-relaxed text-slate-600">
                    {project.description || "No production description has been added yet."}
                  </p>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3">
                  <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-amber-700">
                    Internal notes
                  </div>
                  <p className="whitespace-pre-line text-[12px] leading-relaxed text-amber-900/80">
                    {project.notes || "No internal notes."}
                  </p>
                </div>

                {phases.length ? (
                  <div>
                    <SectionHeader title="Key dates" />
                    <div className="flex flex-wrap gap-2">
                      {phases.map((phase) => (
                        <div
                          key={phase.label}
                          className="min-w-[104px] flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2"
                        >
                          <div className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                            {phase.label}
                          </div>
                          <div className="mt-0.5 text-[12px] font-semibold text-slate-800">
                            {formatDate(phase.date, "dd MMM")}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </CardContent>
            </Card>

            <div className="flex flex-col gap-4">
              <Card>
                <CardHeader>
                  <CardTitle>Details</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col divide-y divide-slate-100">
                  <KeyValue label="Client">{project.client?.name ?? "Internal"}</KeyValue>
                  <KeyValue label="Venue">
                    {project.venue ? `${project.venue.name}${project.venue.city ? `, ${project.venue.city}` : ""}` : "—"}
                  </KeyValue>
                  <KeyValue label="Type">{PROJECT_TYPE_LABELS[project.projectType]}</KeyValue>
                  <KeyValue label="Timezone">{project.timezone}</KeyValue>
                  <KeyValue label="Created">{formatDate(project.createdAt, "dd MMM yyyy")}</KeyValue>
                  <KeyValue label="Updated">{formatDate(project.updatedAt, "dd MMM yyyy")}</KeyValue>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Staffing position</CardTitle>
                  <CardDescription>
                    {project.openPositions ? `${project.openPositions} open positions` : "All requirements covered"}
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col gap-2.5">
                  {project.staffingRequirements.length === 0 ? (
                    <p className="text-[11px] text-slate-500">
                      No staffing requirements defined. Add them when editing the project.
                    </p>
                  ) : (
                    project.staffingRequirements.map((requirement) => {
                      const requirementFill = percent(requirement.filledCount, requirement.requiredCount || 1);
                      return (
                        <div key={requirement.id}>
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="flex min-w-0 items-center gap-1.5">
                              <span
                                className="h-1.5 w-1.5 shrink-0 rounded-full"
                                style={{ backgroundColor: requirement.designationColor }}
                              />
                              <span className="truncate font-medium text-slate-700">
                                {requirement.designationName}
                              </span>
                            </span>
                            <span
                              className={
                                requirement.filledCount >= requirement.requiredCount
                                  ? "font-semibold text-emerald-600"
                                  : "font-semibold text-amber-600"
                              }
                            >
                              {requirement.filledCount}/{requirement.requiredCount}
                            </span>
                          </div>
                          <Progress
                            value={requirementFill}
                            className="mt-1"
                            barClassName={
                              requirement.filledCount >= requirement.requiredCount
                                ? "bg-emerald-500"
                                : "bg-amber-400"
                            }
                          />
                        </div>
                      );
                    })
                  )}
                </CardContent>
              </Card>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader className="flex-row items-center justify-between">
                <div>
                  <CardTitle>Recent team activity</CardTitle>
                  <CardDescription>Changes to this production&apos;s assignments</CardDescription>
                </div>
                <button
                  type="button"
                  onClick={() => setTab("history")}
                  className="text-[11px] font-medium text-indigo-600 hover:text-indigo-700"
                >
                  Full history →
                </button>
              </CardHeader>
              <CardContent>
                <HistoryTimeline items={project.history.slice(0, 5)} showProject={false} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex-row items-center justify-between">
                <div>
                  <CardTitle>Milestones</CardTitle>
                  <CardDescription>Delivery checkpoints for this production</CardDescription>
                </div>
                <button
                  type="button"
                  onClick={() => setTab("milestones")}
                  className="text-[11px] font-medium text-indigo-600 hover:text-indigo-700"
                >
                  Manage →
                </button>
              </CardHeader>
              <CardContent>
                {project.milestones.length === 0 ? (
                  <EmptyState compact icon={<Flag />} title="No milestones" description="Add load-in, show and strike checkpoints." />
                ) : (
                  <div className="flex flex-col divide-y divide-slate-100">
                    {project.milestones.slice(0, 6).map((milestone) => (
                      <MilestoneRow key={milestone.id} milestone={milestone} />
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="team">
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <div>
                <CardTitle>Assigned team</CardTitle>
                <CardDescription>
                  {activeAssignments.length} active allocation{activeAssignments.length === 1 ? "" : "s"} · every
                  change is versioned
                </CardDescription>
              </div>
              {can(user, "assignments.create") && !project.archivedAt ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setAllocateDesignationId(undefined);
                    setAddTeamOpen(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" /> Add team member
                </Button>
              ) : null}
            </CardHeader>
            <CardContent>
              <AssignmentTable
                items={project.assignments}
                onEdit={can(user, "assignments.update") ? (assignment) => setEditAssignment(assignment) : undefined}
                onReplace={can(user, "assignments.update") ? (assignment) => setReplaceTarget(assignment) : undefined}
                onCancel={can(user, "assignments.delete") ? (assignment) => setCancelTarget(assignment) : undefined}
                emptyTitle="No one scheduled yet"
                emptyDescription="Schedule team members to lock in availability and flag conflicts automatically."
                emptyAction={
                  can(user, "assignments.create") ? (
                    <Button
                      size="sm"
                      onClick={() => {
                        setAllocateDesignationId(undefined);
                        setAddTeamOpen(true);
                      }}
                    >
                      <Plus className="h-3.5 w-3.5" /> Schedule team
                    </Button>
                  ) : null
                }
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="staffing">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {project.staffingRequirements.length === 0 ? (
              <Card className="md:col-span-2 xl:col-span-3">
                <EmptyState
                  icon={<ClipboardList />}
                  title="No staffing requirements"
                  description="Define how many people each designation needs, then schedule people against the plan."
                  action={
                    project.canManage ? (
                      <Button size="sm" onClick={() => setEditOpen(true)}>
                        Edit requirements
                      </Button>
                    ) : null
                  }
                />
              </Card>
            ) : (
              project.staffingRequirements.map((requirement) => {
                const requirementFill = percent(requirement.filledCount, requirement.requiredCount || 1);
                const open = Math.max(0, requirement.requiredCount - requirement.filledCount);
                return (
                  <Card key={requirement.id}>
                    <CardHeader>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-xs font-bold text-white"
                            style={{ backgroundColor: requirement.designationColor }}
                          >
                            {requirement.requiredCount}
                          </span>
                          <div>
                            <CardTitle>{requirement.designationName}</CardTitle>
                            <CardDescription>
                              {requirement.isManagerial ? "Managerial role" : "Production team"}
                            </CardDescription>
                          </div>
                        </div>
                        {open ? (
                          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 ring-1 ring-inset ring-amber-200">
                            {open} open
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                            <CheckCircle2 className="h-3 w-3" /> Covered
                          </span>
                        )}
                      </div>
                    </CardHeader>
                    <CardContent className="flex flex-col gap-3">
                      <div>
                        <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500">
                          <span>
                            {requirement.filledCount} of {requirement.requiredCount} filled
                          </span>
                          <span className="font-medium text-slate-700">{requirementFill}%</span>
                        </div>
                        <Progress
                          value={requirementFill}
                          barClassName={open ? "bg-amber-400" : "bg-emerald-500"}
                        />
                      </div>
                      {requirement.notes ? (
                        <p className="text-[11px] leading-relaxed text-slate-500">{requirement.notes}</p>
                      ) : null}
                      {project.assignments.filter(
                        (assignment) =>
                          assignment.designationId === requirement.designationId &&
                          assignment.status !== "cancelled",
                      ).length ? (
                        <div className="flex flex-wrap gap-1">
                          {project.assignments
                            .filter(
                              (assignment) =>
                                assignment.designationId === requirement.designationId &&
                                assignment.status !== "cancelled",
                            )
                            .map((assignment) => (
                              <Link key={assignment.id} href={`/team/${assignment.employeeId}`}>
                                <Avatar name={assignment.employeeName} color={assignment.employeeColor} size="xs" />
                              </Link>
                            ))}
                        </div>
                      ) : null}
                      {can(user, "assignments.create") && !project.archivedAt ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setAllocateDesignationId(requirement.designationId);
                            setAddTeamOpen(true);
                          }}
                        >
                          <Plus className="h-3.5 w-3.5" /> Allocate {requirement.designationName.toLowerCase()}
                        </Button>
                      ) : null}
                    </CardContent>
                  </Card>
                );
              })
            )}
          </div>
        </TabsContent>

        <TabsContent value="milestones">
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <div>
                <CardTitle>Milestones</CardTitle>
                <CardDescription>Load-in, show, strike and custom checkpoints</CardDescription>
              </div>
              {project.canManage ? (
                <Button size="sm" variant="outline" onClick={() => setMilestoneTarget("new")}>
                  <Plus className="h-3.5 w-3.5" /> Add milestone
                </Button>
              ) : null}
            </CardHeader>
            <CardContent>
              {project.milestones.length === 0 ? (
                <EmptyState
                  icon={<Flag />}
                  title="No milestones yet"
                  description="Track load-in, rehearsals, show day and strike so the whole team knows the plan."
                  action={
                    project.canManage ? (
                      <Button size="sm" onClick={() => setMilestoneTarget("new")}>
                        <Plus className="h-3.5 w-3.5" /> Add milestone
                      </Button>
                    ) : null
                  }
                />
              ) : (
                <div className="flex flex-col divide-y divide-slate-100">
                  {[...project.milestones]
                    .sort((a, b) => a.startAt.localeCompare(b.startAt))
                    .map((milestone) => (
                      <MilestoneRow
                        key={milestone.id}
                        milestone={milestone}
                        onEdit={project.canManage ? () => setMilestoneTarget(milestone) : undefined}
                      />
                    ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="history">
          <Card>
            <CardHeader>
              <CardTitle>Assignment history</CardTitle>
              <CardDescription>
                Immutable record of every team change on this production. Entries cannot be edited or deleted.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <HistoryTimeline items={project.history} showProject={false} />
              <div className="mt-3 flex justify-end">
                <Link href={`/history?projectId=${project.id}`}>
                  <Button variant="outline" size="sm">
                    Open full audit history
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>Edit production</DialogTitle>
            <DialogDescription>Update the timeline, client details and staffing plan.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <ProjectForm
              project={project}
              onCancel={() => setEditOpen(false)}
              onSuccess={() => {
                setEditOpen(false);
                toast.success("Project updated.");
              }}
            />
          </DialogBody>
        </DialogContent>
      </Dialog>

      <Dialog open={addTeamOpen} onOpenChange={setAddTeamOpen}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>Schedule someone</DialogTitle>
            <DialogDescription>
              Availability is checked automatically. Blocking conflicts need an authorised override.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <AssignmentForm
              defaultProjectId={project.id}
              defaultDesignationId={allocateDesignationId}
              onCancel={() => setAddTeamOpen(false)}
              onSuccess={() => {
                setAddTeamOpen(false);
                toast.success("Team member scheduled.");
                invalidateAssignmentData(queryClient, project.id);
              }}
            />
          </DialogBody>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editAssignment} onOpenChange={(open) => !open && setEditAssignment(null)}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>Edit assignment</DialogTitle>
            <DialogDescription>Every change is versioned and recorded in the assignment history.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            {editAssignment ? (
              <AssignmentForm
                assignment={editAssignment}
                onCancel={() => setEditAssignment(null)}
                onSuccess={() => {
                  setEditAssignment(null);
                  toast.success("Assignment updated.");
                  invalidateAssignmentData(queryClient, project.id);
                }}
              />
            ) : null}
          </DialogBody>
        </DialogContent>
      </Dialog>

      <ReplaceTeamDialog
        assignment={replaceTarget}
        onOpenChange={(open) => !open && setReplaceTarget(null)}
        onDone={() => {
          setReplaceTarget(null);
          invalidateAssignmentData(queryClient, project.id);
        }}
      />

      <ReasonDialog
        open={!!cancelTarget}
        onOpenChange={(open) => !open && setCancelTarget(null)}
        title="Remove team member?"
        description={
          cancelTarget
            ? `${cancelTarget.employeeName} will be marked cancelled on this production. The original allocation and this change stay in history permanently.`
            : undefined
        }
        confirmLabel="Remove from project"
        destructive
        pending={cancelMutation.isPending}
        onConfirm={(reason) =>
          cancelTarget && cancelMutation.mutate({ assignmentId: cancelTarget.id, reason })
        }
      />

      <Dialog open={!!milestoneTarget} onOpenChange={(open) => !open && setMilestoneTarget(null)}>
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>{milestoneTarget === "new" ? "Add milestone" : "Edit milestone"}</DialogTitle>
            <DialogDescription>Milestones appear on the master calendar and project timeline.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            {milestoneTarget ? (
              <MilestoneForm
                projectId={project.id}
                milestone={milestoneTarget === "new" ? undefined : milestoneTarget}
                onCancel={() => setMilestoneTarget(null)}
                onSuccess={() => {
                  setMilestoneTarget(null);
                  toast.success("Milestone saved.");
                }}
              />
            ) : null}
          </DialogBody>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete this project?"
        description="This permanently removes the production, its assignments, milestones and change history. Archive instead if you might need the record."
        confirmLabel="Delete project"
        destructive
        pending={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
      />
    </div>
  );
}

function MilestoneRow({ milestone, onEdit }: { milestone: Milestone; onEdit?: () => void }) {
  const phase = MILESTONE_PHASE_META[milestone.phase] ?? MILESTONE_PHASE_META.custom;
  const statusStyles: Record<string, string> = {
    pending: "bg-slate-100 text-slate-600",
    in_progress: "bg-sky-50 text-sky-700",
    completed: "bg-emerald-50 text-emerald-700",
    at_risk: "bg-amber-50 text-amber-700",
    cancelled: "bg-rose-50 text-rose-600",
  };
  return (
    <div className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
      <span
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white"
        style={{ backgroundColor: phase.color }}
      >
        <Flag className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate text-[13px] font-medium text-slate-800">{milestone.title}</span>
          <span className={`rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide ${statusStyles[milestone.status] ?? statusStyles.pending}`}>
            {milestone.status.replace("_", " ")}
          </span>
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
          <span className="font-medium" style={{ color: phase.color }}>
            {phase.label}
          </span>
          <span>·</span>
          <span>
            {milestone.endAt
              ? formatRange(milestone.startAt.slice(0, 10), milestone.endAt.slice(0, 10))
              : formatDate(milestone.startAt, "dd MMM yyyy")}
          </span>
          {milestone.description ? (
            <>
              <span>·</span>
              <span className="max-w-[280px] truncate text-slate-400">{milestone.description}</span>
            </>
          ) : null}
        </div>
      </div>
      {onEdit ? (
        <Button variant="ghost" size="icon-sm" onClick={onEdit} aria-label="Edit milestone">
          <Pencil className="h-3.5 w-3.5 text-slate-400" />
        </Button>
      ) : null}
    </div>
  );
}

function invalidateAssignmentData(queryClient: ReturnType<typeof useQueryClient>, projectId?: string) {
  queryClient.invalidateQueries({ queryKey: ["assignments"] });
  queryClient.invalidateQueries({ queryKey: ["calendar"] });
  queryClient.invalidateQueries({ queryKey: ["history"] });
  queryClient.invalidateQueries({ queryKey: ["employees"] });
  queryClient.invalidateQueries({ queryKey: ["project", projectId] });
  queryClient.invalidateQueries({ queryKey: queryKeys.overview });
}
