"use client";

import { FormCardSkeleton, PersonCardGridSkeleton, SkeletonRegion } from "@/components/skeletons";
import * as React from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Avatar, Progress } from "@/components/ui/controls";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState, PageHeader, Spinner, Td, Th, TableShell, Tr } from "@/components/ui/layout-bits";
import { EmployeeStatusBadge, RoleChip } from "@/components/status";
import { EmployeeForm } from "@/components/forms/employee-form";
import { ExpiringDocumentsCard } from "@/components/team/expiring-documents-card";
import { ExpiringVisasCard } from "@/components/team/expiring-visas-card";
import { useEmployee, useEmployees, useLookups } from "@/lib/queries";
import { ApiError } from "@/lib/client";
import { useSession } from "@/components/shell/session";
import { can } from "@/components/shell/nav-config";
import { CREW_TYPE_LABELS, CREW_TYPES, EMPLOYEE_STATUS_META, type EmployeeStatus } from "@/lib/constants";

const PAGE_SIZE = 24;

export default function TeamPage() {
  const user = useSession();
  const queryClient = useQueryClient();
  const { data: lookups } = useLookups();
  const [search, setSearch] = React.useState("");
  const [debounced, setDebounced] = React.useState("");
  const [levelId, setLevelId] = React.useState("");
  const [branchId, setBranchId] = React.useState("");
  const [crewType, setCrewType] = React.useState("");
  const [departmentId, setDepartmentId] = React.useState("");
  const [status, setStatus] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [editTarget, setEditTarget] = React.useState<string | null>(null);

  React.useEffect(() => {
    const timer = setTimeout(() => setDebounced(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  const filters = React.useMemo(
    () => ({
      q: debounced || undefined,
      levelId: levelId || undefined,
      branchId: branchId || undefined,
      crewType: crewType || undefined,
      departmentId: departmentId || undefined,
      status: status || undefined,
      page,
      pageSize: PAGE_SIZE,
    }),
    [debounced, levelId, branchId, crewType, departmentId, status, page],
  );

  const { data, isLoading, isFetching, isError, refetch } = useEmployees(filters);
  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = data?.totalPages ?? 1;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="People"
        title="Crew"
        description="Everyone you schedule, most senior first. See who is free, who is booked and whose visa needs attention."
        actions={
          can(user, "employees.create") ? (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> Add crew member
            </Button>
          ) : null
        }
      />

      <ExpiringVisasCard />
      <ExpiringDocumentsCard />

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
              placeholder="Search crew…"
              aria-label="Search crew by name, email, code or job title"
              className="pl-9"
            />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:flex">
            <Select
              value={departmentId}
              onChange={(event) => {
                setDepartmentId(event.target.value);
                setPage(1);
              }}
              className="lg:w-40"
              aria-label="All departments"
            >
              <option value="">All departments</option>
              {lookups?.departments
                .filter((department) => !lookups.crewScope.departmentIds || lookups.crewScope.departmentIds.includes(department.id))
                .map((department) => (
                  <option key={department.id} value={department.id}>
                    {department.name}
                  </option>
                ))}
            </Select>
            <Select
              value={branchId}
              onChange={(event) => {
                setBranchId(event.target.value);
                setPage(1);
              }}
              className="lg:w-36"
              aria-label="All branches"
            >
              <option value="">All branches</option>
              {lookups?.branches
                .filter((branch) => !lookups.crewScope.branchIds || lookups.crewScope.branchIds.includes(branch.id))
                .map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
            </Select>
            <Select
              value={levelId}
              onChange={(event) => {
                setLevelId(event.target.value);
                setPage(1);
              }}
              className="lg:w-36"
              aria-label="All levels"
            >
              <option value="">All levels</option>
              {lookups?.levels.map((level) => (
                <option key={level.id} value={level.id}>
                  {level.name}
                </option>
              ))}
            </Select>
            <Select
              value={crewType}
              onChange={(event) => {
                setCrewType(event.target.value);
                setPage(1);
              }}
              className="lg:w-36"
              aria-label="All crew types"
            >
              <option value="">All crew types</option>
              {CREW_TYPES.map((type) => (
                <option key={type} value={type}>
                  {CREW_TYPE_LABELS[type]}
                </option>
              ))}
            </Select>
            <Select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
              className="lg:w-32"
            >
              <option value="">Any status</option>
              {(Object.keys(EMPLOYEE_STATUS_META) as EmployeeStatus[]).map((key) => (
                <option key={key} value={key}>
                  {EMPLOYEE_STATUS_META[key].label}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <div className="mt-2.5 flex items-center gap-2 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
          <SlidersHorizontal className="h-3.5 w-3.5" />
          {isFetching && !isLoading ? <Spinner /> : null}
          <span>
            {total} crew {total === 1 ? "member" : "members"}
            {debounced ? ` matching “${debounced}”` : ""}
          </span>
        </div>
      </Card>

      {isError ? (
        <Card className="p-6 text-sm text-rose-600">
          Couldn't load the crew list.{" "}
          <button className="font-medium underline" onClick={() => refetch()}>
            Retry
          </button>
        </Card>
      ) : isLoading ? (
        <SkeletonRegion label="Loading crew">
          <PersonCardGridSkeleton />
        </SkeletonRegion>
      ) : items.length === 0 ? (
        <Card className="p-4">
          <EmptyState
            icon={<Users />}
            title={debounced || levelId || branchId || crewType || departmentId || status ? "No crew match these filters" : "No crew yet"}
            description={
              debounced || levelId || branchId || crewType || departmentId || status
                ? "Try different filters or search terms."
                : "Add your crew to start allocating them to projects."
            }
            action={
              can(user, "employees.create") ? (
                <Button size="sm" onClick={() => setCreateOpen(true)}>
                  <Plus className="h-3.5 w-3.5" /> Add crew member
                </Button>
              ) : null
            }
          />
        </Card>
      ) : (
        <div className="pf-stagger grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((employee) => (
            <Card key={employee.id} className="pf-lift group p-3.5">
              <div className="flex items-start gap-3">
                <Avatar name={employee.name} color={employee.avatarColor} src={employee.photoUrl} size="lg" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        href={`/team/${employee.id}`}
                        className="block truncate text-sm font-semibold text-slate-900 hover:text-indigo-700"
                      >
                        {employee.name}
                      </Link>
                      <div className="truncate text-[11px] text-slate-500">{employee.email}</div>
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          aria-label={`Actions for ${employee.name}`}
                          className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 opacity-0 transition-opacity hover:bg-slate-100 hover:text-slate-700 focus-visible:opacity-100 group-hover:opacity-100"
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem asChild>
                          <Link href={`/team/${employee.id}`}>Open profile</Link>
                        </DropdownMenuItem>
                        {can(user, "employees.update") ? (
                          <DropdownMenuItem onSelect={() => setEditTarget(employee.id)}>
                            <Pencil className="h-4 w-4" /> Edit crew member
                          </DropdownMenuItem>
                        ) : null}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <RoleChip name={employee.designationName} color={employee.designationColor} />
                    <EmployeeStatusBadge status={employee.status} />
                    {employee.crewType !== "staff" ? (
                      <span className="rounded bg-violet-50 px-1.5 py-0.5 text-[10px] font-medium text-violet-700 ring-1 ring-inset ring-violet-200 dark:bg-violet-500/10 dark:text-violet-300 dark:ring-violet-400/30">
                        {CREW_TYPE_LABELS[employee.crewType]}
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-1 truncate text-[11px] text-slate-500">
                    {employee.departmentName}
                    {employee.branchName ? ` · ${employee.branchName}` : " · No branch"}
                    {employee.levelName ? ` · ${employee.levelName}` : ""}
                  </div>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-100 pt-2.5 text-center">
                <div>
                  <div className="text-[15px] font-semibold text-slate-900">{employee.activeAssignments}</div>
                  <div className="text-[9px] uppercase tracking-wide text-slate-400">Active</div>
                </div>
                <div>
                  <div className="text-[15px] font-semibold text-slate-900">{employee.upcomingAssignments}</div>
                  <div className="text-[9px] uppercase tracking-wide text-slate-400">Upcoming</div>
                </div>
                <div>
                  <div className="text-[15px] font-semibold text-slate-900">{employee.utilization}%</div>
                  <div className="text-[9px] uppercase tracking-wide text-slate-400">Utilised</div>
                </div>
              </div>

              <div className="mt-2">
                <Progress
                  value={employee.utilization}
                  barClassName={
                    employee.utilization >= 90 ? "bg-rose-500" : employee.utilization >= 70 ? "bg-amber-500" : "bg-emerald-500"
                  }
                />
              </div>

              {employee.skills.length ? (
                <div className="mt-2 flex flex-wrap gap-1">
                  {employee.skills.slice(0, 4).map((skill) => (
                    <span
                      key={skill}
                      className="rounded bg-slate-50 px-1.5 py-0.5 text-[9px] font-medium text-slate-500 ring-1 ring-inset ring-slate-200"
                    >
                      {skill}
                    </span>
                  ))}
                  {employee.skills.length > 4 ? (
                    <span className="px-1 py-0.5 text-[9px] text-slate-400">+{employee.skills.length - 4}</span>
                  ) : null}
                </div>
              ) : null}
            </Card>
          ))}
        </div>
      )}

      {totalPages > 1 ? (
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>
            Page {page} of {totalPages} · {total} people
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
            <DialogTitle>Add crew member</DialogTitle>
            <DialogDescription>Create a personnel profile that can be allocated to projects.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <EmployeeForm
              onCancel={() => setCreateOpen(false)}
              onSuccess={() => {
                setCreateOpen(false);
                toast.success("Crew member added.");
                queryClient.invalidateQueries({ queryKey: ["employees"] });
              }}
            />
          </DialogBody>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editTarget} onOpenChange={(open) => !open && setEditTarget(null)}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>Edit crew member</DialogTitle>
            <DialogDescription>Update department, branch, job title, capacity, skills and contact details.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            {editTarget ? (
              <EmployeeEditLoader
                id={editTarget}
                onCancel={() => setEditTarget(null)}
                onSuccess={() => {
                  setEditTarget(null);
                  toast.success("Crew profile updated.");
                  queryClient.invalidateQueries({ queryKey: ["employees"] });
                  queryClient.invalidateQueries({ queryKey: ["employee", editTarget] });
                }}
              />
            ) : null}
          </DialogBody>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function EmployeeEditLoader({
  id,
  onCancel,
  onSuccess,
}: {
  id: string;
  onCancel: () => void;
  onSuccess: () => void;
}) {
  const { data, isLoading, isError } = useEmployee(id);

  if (isLoading)
    return (
      <SkeletonRegion label="Loading profile">
        <FormCardSkeleton fields={6} className="border-0 p-0 shadow-none" />
      </SkeletonRegion>
    );
  if (isError || !data) return <p className="text-xs text-rose-600">Unable to load this team profile.</p>;
  return <EmployeeForm employee={data} onCancel={onCancel} onSuccess={onSuccess} />;
}
