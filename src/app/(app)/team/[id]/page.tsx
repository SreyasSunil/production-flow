"use client";

import { DetailSkeleton, SkeletonRegion } from "@/components/skeletons";
import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  CalendarPlus,
  ClipboardList,
  Clock,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plane,
  Plus,
  Trash2,
  UserRound,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Progress, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/controls";
import { EmptyState, KeyValue, PageHeader, StatCard } from "@/components/ui/layout-bits";
import { EmployeeStatusBadge, RoleChip } from "@/components/status";
import { AssignmentTable } from "@/components/assignments/assignment-table";
import { HistoryTimeline } from "@/components/history-timeline";
import { EmployeeForm } from "@/components/forms/employee-form";
import { AssignmentForm } from "@/components/forms/assignment-form";
import { AvailabilityForm } from "@/components/forms/availability-form";
import { ConfirmDialog } from "@/components/dialogs/confirm-dialog";
import { DocumentsPanel, documentName } from "@/components/team/documents-panel";
import { VisasPanel } from "@/components/team/visas-panel";
import { AssetsPanel } from "@/components/team/assets-panel";
import { CrewPhoto } from "@/components/team/crew-photo";
import { useEmployee } from "@/lib/queries";
import { apiFetch, ApiError, queryKeys } from "@/lib/client";
import { useSession } from "@/components/shell/session";
import { can } from "@/components/shell/nav-config";
import { formatDate, formatRange } from "@/lib/dates";
import { AVAILABILITY_TYPE_LABELS, CREW_TYPE_LABELS, EMPLOYMENT_TYPE_LABELS } from "@/lib/constants";
import type { AssignmentRow, AvailabilityRow } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function TeamDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id;
  const router = useRouter();
  const user = useSession();
  const queryClient = useQueryClient();
  const { data: employee, isLoading, isError, refetch } = useEmployee(id);
  // ?tab=visas lets the "Visas needing attention" list open the right tab directly.
  const [tab, setTab] = React.useState(() =>
    typeof window !== "undefined" ? (new URLSearchParams(window.location.search).get("tab") ?? "schedule") : "schedule",
  );
  const [editOpen, setEditOpen] = React.useState(false);
  const [assignOpen, setAssignOpen] = React.useState(false);
  const [editAssignment, setEditAssignment] = React.useState<AssignmentRow | null>(null);
  const [availabilityOpen, setAvailabilityOpen] = React.useState(false);
  const [deleteAvailability, setDeleteAvailability] = React.useState<AvailabilityRow | null>(null);

  const removeAvailability = useMutation({
    mutationFn: (availabilityId: string) => apiFetch(`/api/availability/${availabilityId}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success("Unavailability removed.");
      queryClient.invalidateQueries({ queryKey: queryKeys.employee(id ?? "") });
      queryClient.invalidateQueries({ queryKey: ["availability"] });
      setDeleteAvailability(null);
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Unable to remove record."),
  });

  if (isLoading) {
    return (
      <SkeletonRegion label="Loading crew member">
        <DetailSkeleton />
      </SkeletonRegion>
    );
  }

  if (isError || !employee) {
    return (
      <Card className="p-6">
        <div className="flex items-center justify-between">
          <p className="text-sm text-rose-600">This crew profile couldn't be loaded. It may have been removed, or it's outside the departments and branches you look after.</p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              Retry
            </Button>
            <Link href="/team">
              <Button variant="outline" size="sm">
                Back to crew
              </Button>
            </Link>
          </div>
        </div>
      </Card>
    );
  }

  const active = employee.assignments.filter((assignment) => assignment.status !== "cancelled");
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = active.filter((assignment) => assignment.startDate > today);
  const current = active.filter((assignment) => assignment.startDate <= today && assignment.endDate >= today);
  const attention = employee.documents.filter((doc) => doc.status === "expired" || doc.status === "expiring");
  const visaAttention = employee.visas.filter((visa) => visa.status === "expired" || visa.status === "expiring");
  const assetsInHand = employee.assets.filter((asset) => !asset.returnedOn).length;

  return (
    <div className="flex flex-col gap-4">
      <Link
        href="/team"
        className="inline-flex w-fit items-center gap-1 text-[11px] font-medium text-slate-500 transition-colors hover:text-slate-800"
      >
        <ArrowLeft className="h-3 w-3" /> All crew
      </Link>

      <PageHeader
        eyebrow={
          <span className="flex items-center gap-2">
            <span className="font-mono text-[11px] text-slate-400">{employee.employeeCode}</span>
            <EmployeeStatusBadge status={employee.status} />
            <span className="normal-case tracking-normal text-slate-400">
              {CREW_TYPE_LABELS[employee.crewType]} · {EMPLOYMENT_TYPE_LABELS[employee.employmentType] ?? employee.employmentType}
            </span>
          </span>
        }
        title={
          <span className="flex items-center gap-3">
            <CrewPhoto
              employeeId={employee.id}
              name={employee.name}
              color={employee.avatarColor}
              photoUrl={employee.photoUrl}
              canEdit={can(user, "employees.update")}
            />
            {employee.name}
          </span>
        }
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <RoleChip name={employee.designationName} color={employee.designationColor} />
            <span>
              {employee.departmentName}
              {employee.branchName ? ` · ${employee.branchName}` : ""}
              {employee.levelName ? ` · ${employee.levelName}` : ""}
            </span>
            {employee.location ? (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3" /> {employee.location}
              </span>
            ) : null}
            <span className="inline-flex items-center gap-1">
              <Mail className="h-3 w-3" /> {employee.email}
            </span>
            {employee.phone ? (
              <span className="inline-flex items-center gap-1">
                <Phone className="h-3 w-3" /> {employee.phone}
              </span>
            ) : null}
          </span>
        }
        actions={
          <>
            <Link href={`/calendar?employee=${employee.id}`}>
              <Button variant="outline" size="sm">
                <CalendarDays className="h-3.5 w-3.5" /> Calendar
              </Button>
            </Link>
            {can(user, "availability.manage") ? (
              <Button variant="outline" size="sm" onClick={() => setAvailabilityOpen(true)}>
                <Plane className="h-3.5 w-3.5" /> Record leave
              </Button>
            ) : null}
            {can(user, "employees.update") ? (
              <Button size="sm" onClick={() => setEditOpen(true)}>
                <Pencil className="h-3.5 w-3.5" /> Edit
              </Button>
            ) : null}
          </>
        }
      />

      {visaAttention.length ? (
        <button
          type="button"
          onClick={() => setTab("visas")}
          className={cn(
            "flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-left text-[12px]",
            visaAttention.some((visa) => visa.status === "expired")
              ? "border-rose-200 bg-rose-50 text-rose-800"
              : "border-amber-200 bg-amber-50 text-amber-800",
          )}
        >
          <Plane className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            {visaAttention
              .map((visa) => {
                const what = visa.dueKind === "re_entry" ? `${visa.visaTypeName} re-entry` : visa.visaTypeName;
                return visa.status === "expired"
                  ? `${what} has passed`
                  : `${what} due in ${visa.daysToExpiry} day${visa.daysToExpiry === 1 ? "" : "s"}`;
              })
              .join(" · ")}
          </span>
        </button>
      ) : null}

      {attention.length ? (
        <button
          type="button"
          onClick={() => setTab("documents")}
          className={cn(
            "flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-left text-[12px]",
            attention.some((doc) => doc.status === "expired")
              ? "border-rose-200 bg-rose-50 text-rose-800"
              : "border-amber-200 bg-amber-50 text-amber-800",
          )}
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            {attention
              .map((doc) =>
                doc.status === "expired"
                  ? `${documentName(doc)} expired`
                  : `${documentName(doc)} expires in ${doc.daysToExpiry} day${doc.daysToExpiry === 1 ? "" : "s"}`,
              )
              .join(" · ")}
          </span>
        </button>
      ) : null}

      <div className="pf-stagger grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Current allocations"
          value={current.length}
          hint={current[0] ? current[0].projectName : "Not on a project today"}
          icon={<ClipboardList />}
          accent="indigo"
        />
        <StatCard
          label="Upcoming"
          value={upcoming.length}
          hint={upcoming[0] ? `Next: ${formatDate(upcoming[0].startDate, "dd MMM")}` : "Nothing scheduled"}
          icon={<CalendarDays />}
          accent="sky"
        />
        <StatCard
          label="Utilisation"
          value={`${employee.utilization}%`}
          hint={`${employee.weeklyCapacityHours}h weekly capacity`}
          icon={<Clock />}
          accent={employee.utilization > 90 ? "rose" : employee.utilization > 70 ? "amber" : "emerald"}
        />
        <StatCard
          label="Leave blocks"
          value={employee.availability.length}
          hint={
            employee.availability.length
              ? `${employee.availability.filter((row) => row.status === "approved").length} approved`
              : "No unavailability recorded"
          }
          icon={<Plane />}
          accent="violet"
        />
      </div>

      <Tabs value={tab} onValueChange={setTab} className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <TabsList className="overflow-x-auto">
            <TabsTrigger value="schedule">Schedule</TabsTrigger>
            <TabsTrigger value="availability">Availability</TabsTrigger>
            <TabsTrigger value="profile">Profile</TabsTrigger>
            <TabsTrigger value="visas">
              Visas
              {visaAttention.length ? (
                <span className="ml-1 rounded-full bg-rose-500 px-1.5 text-[9px] font-bold text-white">
                  {visaAttention.length}
                </span>
              ) : null}
            </TabsTrigger>
            <TabsTrigger value="documents">
              Documents
              {attention.length ? (
                <span className="ml-1 rounded-full bg-amber-500 px-1.5 text-[9px] font-bold text-white">
                  {attention.length}
                </span>
              ) : null}
            </TabsTrigger>
            <TabsTrigger value="assets">Assets{assetsInHand ? ` (${assetsInHand})` : ""}</TabsTrigger>
            <TabsTrigger value="history">History</TabsTrigger>
          </TabsList>
          {can(user, "assignments.create") ? (
            <Button size="sm" onClick={() => setAssignOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> Allocate to project
            </Button>
          ) : null}
        </div>

        <TabsContent value="schedule" className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Project allocations</CardTitle>
              <CardDescription>
                {active.length} active allocation
                {active.length === 1 ? "" : "s"} · conflicts are checked when assigning
              </CardDescription>
            </CardHeader>
            <CardContent>
              <AssignmentTable
                items={employee.assignments}
                showProject
                onEdit={can(user, "assignments.update") ? (assignment) => setEditAssignment(assignment) : undefined}
                emptyTitle="Not allocated to any project"
                emptyDescription="Schedule this crew member on a project to start building their calendar."
                emptyAction={
                  can(user, "assignments.create") ? (
                    <Button size="sm" onClick={() => setAssignOpen(true)}>
                      <Plus className="h-3.5 w-3.5" /> Allocate to project
                    </Button>
                  ) : null
                }
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Recently completed</CardTitle>
              <CardDescription>Projects this person has worked on</CardDescription>
            </CardHeader>
            <CardContent>
              {employee.pastProjects.length === 0 ? (
                <EmptyState compact icon={<Users />} title="No completed projects yet" />
              ) : (
                <div className="flex flex-col divide-y divide-slate-100">
                  {employee.pastProjects.map((project) => (
                    <Link
                      key={project.projectId}
                      href={`/projects/${project.projectId}`}
                      className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0 hover:bg-slate-50"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[13px] font-medium text-slate-800">{project.projectName}</div>
                        <div className="font-mono text-[10px] text-slate-400">{project.projectCode}</div>
                      </div>
                      <span className="shrink-0 text-[11px] text-slate-500">
                        {formatRange(project.startDate, project.endDate)}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="availability">
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <div>
                <CardTitle>Leave &amp; unavailability</CardTitle>
                <CardDescription>Blocked dates count as conflicts when allocating this person</CardDescription>
              </div>
              {can(user, "availability.manage") ? (
                <Button size="sm" variant="outline" onClick={() => setAvailabilityOpen(true)}>
                  <Plus className="h-3.5 w-3.5" /> Add block
                </Button>
              ) : null}
            </CardHeader>
            <CardContent>
              {employee.availability.length === 0 ? (
                <EmptyState
                  compact
                  icon={<Plane />}
                  title="No unavailability recorded"
                  description="Record leave, training or travel so the conflict engine can protect this crew member."
                />
              ) : (
                <div className="flex flex-col divide-y divide-slate-100">
                  {employee.availability.map((row) => (
                    <div key={row.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-50 text-violet-600">
                        <Plane className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[13px] font-medium text-slate-800">
                            {AVAILABILITY_TYPE_LABELS[row.type] ?? row.type}
                          </span>
                          <span
                            className={cn(
                              "rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide ring-1 ring-inset",
                              row.status === "approved"
                                ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                                : row.status === "pending"
                                  ? "bg-amber-50 text-amber-700 ring-amber-200"
                                  : "bg-rose-50 text-rose-600 ring-rose-200",
                            )}
                          >
                            {row.status}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {formatRange(row.startDate, row.endDate)}
                          {row.reason ? ` · ${row.reason}` : ""}
                        </div>
                      </div>
                      {can(user, "availability.manage") ? (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => setDeleteAvailability(row)}
                          aria-label="Remove availability block"
                        >
                          <Trash2 className="h-3.5 w-3.5 text-slate-400" />
                        </Button>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="visas">
          <VisasPanel
            employeeId={employee.id}
            visas={employee.visas}
            canEdit={can(user, "employees.update")}
            isAdmin={can(user, "admin.taxonomy")}
          />
        </TabsContent>

        <TabsContent value="documents">
          <DocumentsPanel
            employeeId={employee.id}
            documents={employee.documents}
            canEdit={can(user, "employees.update")}
          />
        </TabsContent>

        <TabsContent value="assets">
          <AssetsPanel employeeId={employee.id} assets={employee.assets} canEdit={can(user, "employees.update")} />
        </TabsContent>

        <TabsContent value="history">
          <Card>
            <CardHeader>
              <CardTitle>Assignment history</CardTitle>
              <CardDescription>Every scheduling change involving this crew member</CardDescription>
            </CardHeader>
            <CardContent>
              <HistoryTimeline items={employee.history} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="profile">
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Skills &amp; remarks</CardTitle>
                <CardDescription>Capabilities used when matching people to projects</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <div>
                  <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Skills</div>
                  {employee.skills.length ? (
                    <div className="flex flex-wrap gap-1.5">
                      {employee.skills.map((skill) => (
                        <span
                          key={skill}
                          className="rounded-md bg-indigo-50 px-2 py-1 text-[11px] font-medium text-indigo-700 ring-1 ring-inset ring-indigo-100"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[12px] text-slate-500">No skills recorded.</p>
                  )}
                </div>
                <div>
                  <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Remarks</div>
                  <p className="whitespace-pre-line text-[13px] leading-relaxed text-slate-600">
                    {employee.notes || "No remarks for this crew member."}
                  </p>
                </div>
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-500">
                    <span className="font-semibold uppercase tracking-wide text-slate-400">Utilisation</span>
                    <span className="font-medium text-slate-700">{employee.utilization}%</span>
                  </div>
                  <Progress
                    value={employee.utilization}
                    barClassName={employee.utilization > 90 ? "bg-rose-500" : "bg-indigo-500"}
                  />
                </div>
              </CardContent>
            </Card>

            <div className="flex flex-col gap-4">
              <Card>
                <CardHeader>
                  <CardTitle>Personal details</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col divide-y divide-slate-100">
                  <KeyValue label="Nationality">{employee.nationality || "—"}</KeyValue>
                  <KeyValue label="Date of birth">
                    {employee.dateOfBirth ? formatDate(employee.dateOfBirth) : "—"}
                  </KeyValue>
                  <KeyValue label="Phone">{employee.phone || "—"}</KeyValue>
                  <KeyValue label="Emergency contact">
                    {employee.emergencyContactName || employee.emergencyContactPhone
                      ? [employee.emergencyContactName, employee.emergencyContactPhone].filter(Boolean).join(" · ")
                      : "—"}
                  </KeyValue>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Employment</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col divide-y divide-slate-100">
                  <KeyValue label="Designation">{employee.designationName}</KeyValue>
                  <KeyValue label="Category">{employee.designationCategory}</KeyValue>
                  <KeyValue label="Department">{employee.departmentName}</KeyValue>
                  <KeyValue label="Employment">
                    {EMPLOYMENT_TYPE_LABELS[employee.employmentType] ?? employee.employmentType}
                  </KeyValue>
                  <KeyValue label="Weekly capacity">{employee.weeklyCapacityHours} hours</KeyValue>
                  <KeyValue label="Timezone">{employee.timezone}</KeyValue>
                  <KeyValue label="Hired">{employee.hireDate ? formatDate(employee.hireDate) : "—"}</KeyValue>
                  <KeyValue label="Team code">
                    <span className="font-mono text-[11px]">{employee.employeeCode}</span>
                  </KeyValue>
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>
      </Tabs>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>Edit crew member</DialogTitle>
            <DialogDescription>Update role, capacity, skills and contact details.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <EmployeeForm
              employee={employee}
              onCancel={() => setEditOpen(false)}
              onSuccess={() => {
                setEditOpen(false);
                toast.success("Team profile updated.");
                queryClient.invalidateQueries({ queryKey: ["employees"] });
                queryClient.invalidateQueries({
                  queryKey: queryKeys.employee(employee.id),
                });
              }}
            />
          </DialogBody>
        </DialogContent>
      </Dialog>

      <Dialog open={assignOpen} onOpenChange={setAssignOpen}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>Allocate to project</DialogTitle>
            <DialogDescription>
              Availability and double-booking are checked automatically before the allocation is saved.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <AssignmentForm
              defaultEmployeeId={employee.id}
              onCancel={() => setAssignOpen(false)}
              onSuccess={() => {
                setAssignOpen(false);
                toast.success("Crew member scheduled.");
                queryClient.invalidateQueries({ queryKey: ["assignments"] });
                queryClient.invalidateQueries({ queryKey: ["calendar"] });
                queryClient.invalidateQueries({ queryKey: ["history"] });
                queryClient.invalidateQueries({
                  queryKey: queryKeys.employee(employee.id),
                });
              }}
            />
          </DialogBody>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editAssignment} onOpenChange={(open) => !open && setEditAssignment(null)}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>Edit assignment</DialogTitle>
            <DialogDescription>Changes are versioned and recorded in immutable history.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            {editAssignment ? (
              <AssignmentForm
                assignment={editAssignment}
                onCancel={() => setEditAssignment(null)}
                onSuccess={() => {
                  setEditAssignment(null);
                  toast.success("Assignment updated.");
                  queryClient.invalidateQueries({ queryKey: ["assignments"] });
                  queryClient.invalidateQueries({ queryKey: ["calendar"] });
                  queryClient.invalidateQueries({ queryKey: ["history"] });
                  queryClient.invalidateQueries({
                    queryKey: queryKeys.employee(employee.id),
                  });
                }}
              />
            ) : null}
          </DialogBody>
        </DialogContent>
      </Dialog>

      <Dialog open={availabilityOpen} onOpenChange={setAvailabilityOpen}>
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>Record unavailability</DialogTitle>
            <DialogDescription>
              Blocked dates are surfaced as conflicts whenever this crew member overlaps a project.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <AvailabilityForm
              defaultEmployeeId={employee.id}
              onCancel={() => setAvailabilityOpen(false)}
              onSuccess={() => {
                setAvailabilityOpen(false);
                toast.success("Unavailability recorded.");
                queryClient.invalidateQueries({
                  queryKey: queryKeys.employee(employee.id),
                });
              }}
            />
          </DialogBody>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteAvailability}
        onOpenChange={(open) => !open && setDeleteAvailability(null)}
        title="Remove this unavailability block?"
        description={
          deleteAvailability
            ? `${AVAILABILITY_TYPE_LABELS[deleteAvailability.type] ?? deleteAvailability.type} from ${formatRange(
                deleteAvailability.startDate,
                deleteAvailability.endDate,
              )} will be deleted. The crew member becomes available again for those dates.`
            : undefined
        }
        confirmLabel="Remove block"
        destructive
        pending={removeAvailability.isPending}
        onConfirm={() => deleteAvailability && removeAvailability.mutate(deleteAvailability.id)}
      />
    </div>
  );
}
