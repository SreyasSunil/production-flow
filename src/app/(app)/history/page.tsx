"use client";

import * as React from "react";
import {
  ChevronLeft,
  ChevronRight,
  History as HistoryIcon,
  Lock,
  Search,
  ShieldAlert,
  SlidersHorizontal,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { PageHeader, Spinner, EmptyState } from "@/components/ui/layout-bits";
import { HistoryTimeline } from "@/components/history-timeline";
import { ExportLink, PrintButton } from "@/components/export-buttons";
import { useHistory, useHistoryOptions, useLookups } from "@/lib/queries";
import { useSession } from "@/components/shell/session";
import { can } from "@/components/shell/nav-config";
import { CHANGE_TYPE_META, CHANGE_TYPES, type ChangeType } from "@/lib/constants";

const PAGE_SIZE = 30;

export default function HistoryPage() {
  const user = useSession();
  const { data: lookups } = useLookups();
  const { data: options } = useHistoryOptions();
  const [search, setSearch] = React.useState("");
  const [debounced, setDebounced] = React.useState("");
  const [employeeId, setEmployeeId] = React.useState("");
  const [projectId, setProjectId] = React.useState("");
  const [roleId, setRoleId] = React.useState("");
  const [userId, setUserId] = React.useState("");
  const [changeType, setChangeType] = React.useState("");
  const [from, setFrom] = React.useState("");
  const [to, setTo] = React.useState("");
  const [page, setPage] = React.useState(1);

  React.useEffect(() => {
    const timer = setTimeout(() => setDebounced(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const projectParam = params.get("projectId");
    const employeeParam = params.get("employeeId");
    if (projectParam) setProjectId(projectParam);
    if (employeeParam) setEmployeeId(employeeParam);
  }, []);

  const filters = React.useMemo(
    () => ({
      q: debounced || undefined,
      employeeId: employeeId || undefined,
      projectId: projectId || undefined,
      roleId: roleId || undefined,
      userId: userId || undefined,
      changeType: changeType || undefined,
      from: from || undefined,
      to: to || undefined,
      page,
      pageSize: PAGE_SIZE,
    }),
    [debounced, employeeId, projectId, roleId, userId, changeType, from, to, page],
  );

  const { data, isLoading, isFetching, isError, refetch } = useHistory(filters);

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = data?.totalPages ?? 1;
  const overrides = items.filter((event) => event.overrideConflicts).length;
  const hasFilters = !!(
    debounced ||
    employeeId ||
    projectId ||
    roleId ||
    userId ||
    changeType ||
    from ||
    to
  );

  function clearFilters() {
    setSearch("");
    setEmployeeId("");
    setProjectId("");
    setRoleId("");
    setUserId("");
    setChangeType("");
    setFrom("");
    setTo("");
    setPage(1);
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Audit trail"
        title="Assignment History"
        description="An append-only record of every scheduling decision. Entries carry a server timestamp and cannot be edited or deleted."
        actions={
          <>
            <PrintButton />
            {can(user, "exports.run") ? <ExportLink href="/api/export/calendar" label="Export schedule" /> : null}
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="flex items-center gap-3 p-3.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
            <HistoryIcon className="h-4 w-4" />
          </span>
          <div>
            <div className="text-lg font-semibold leading-none text-slate-900">{total}</div>
            <div className="mt-0.5 text-[11px] text-slate-500">
              Recorded change{total === 1 ? "" : "s"}
              {hasFilters ? " matching filters" : ""}
            </div>
          </div>
        </Card>
        <Card className="flex items-center gap-3 p-3.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
            <ShieldAlert className="h-4 w-4" />
          </span>
          <div>
            <div className="text-lg font-semibold leading-none text-slate-900">{overrides}</div>
            <div className="mt-0.5 text-[11px] text-slate-500">Conflict overrides on this page</div>
          </div>
        </Card>
        <Card className="flex items-center gap-3 p-3.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
            <Lock className="h-4 w-4" />
          </span>
          <div>
            <div className="text-lg font-semibold leading-none text-slate-900">Immutable</div>
            <div className="mt-0.5 text-[11px] text-slate-500">Database-enforced append-only log</div>
          </div>
        </Card>
        <Card className="p-3.5">
          <div className="mb-1.5 text-[11px] font-medium text-slate-500">Change type mix</div>
          <div className="flex flex-wrap gap-1">
            {(options?.changeTypes ?? []).slice(0, 5).map((entry) => (
              <button
                key={entry.type}
                type="button"
                onClick={() => {
                  setChangeType(entry.type);
                  setPage(1);
                }}
                className={`rounded-full px-2 py-0.5 text-[10px] font-medium ring-1 ring-inset ${
                  CHANGE_TYPE_META[entry.type]?.badge ?? "bg-slate-100 text-slate-600 ring-slate-200"
                }`}
              >
                {CHANGE_TYPE_META[entry.type]?.label ?? entry.type} · {entry.count}
              </button>
            ))}
            {!options?.changeTypes.length ? <span className="text-[11px] text-slate-400">No events yet</span> : null}
          </div>
        </Card>
      </div>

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
                placeholder="Search reasons, notes or names…"
                className="pl-9"
              />
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:flex">
              <Select
                value={changeType}
                onChange={(event) => {
                  setChangeType(event.target.value);
                  setPage(1);
                }}
                className="lg:w-40"
              >
                <option value="">All changes</option>
                {CHANGE_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {CHANGE_TYPE_META[type].label}
                  </option>
                ))}
              </Select>
              <Select
                value={employeeId}
                onChange={(event) => {
                  setEmployeeId(event.target.value);
                  setPage(1);
                }}
                className="lg:w-40"
              >
                <option value="">Everyone</option>
                {lookups?.employees.map((employee) => (
                  <option key={employee.id} value={employee.id}>
                    {employee.name}
                  </option>
                ))}
              </Select>
              <Select
                value={projectId}
                onChange={(event) => {
                  setProjectId(event.target.value);
                  setPage(1);
                }}
                className="lg:w-48"
              >
                <option value="">All projects</option>
                {lookups?.projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.projectCode} · {project.name}
                  </option>
                ))}
              </Select>
              <Select
                value={userId}
                onChange={(event) => {
                  setUserId(event.target.value);
                  setPage(1);
                }}
                className="lg:w-40"
              >
                <option value="">Any author</option>
                {(options?.users ?? []).map((owner) => (
                  <option key={owner.id} value={owner.id}>
                    {owner.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5">
            <SlidersHorizontal className="h-3.5 w-3.5 text-slate-400" />
            <Select
              value={roleId}
              onChange={(event) => {
                setRoleId(event.target.value);
                setPage(1);
              }}
              className="h-7 w-40 text-[11px]"
            >
              <option value="">Any role</option>
              {lookups?.designations.map((designation) => (
                <option key={designation.id} value={designation.id}>
                  {designation.name}
                </option>
              ))}
            </Select>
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
            {hasFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="text-[11px] font-medium text-indigo-600 hover:text-indigo-700"
              >
                Clear all
              </button>
            ) : null}
            <span className="ml-auto text-[11px] text-slate-500">
              {isFetching && !isLoading ? <Spinner /> : null}
              {total} event{total === 1 ? "" : "s"}
            </span>
          </div>
        </div>
      </Card>

      <Card className="p-5">
        {isError ? (
          <div className="text-sm text-rose-600">
            Failed to load assignment history.{" "}
            <button className="font-medium underline" onClick={() => refetch()}>
              Retry
            </button>
          </div>
        ) : isLoading ? (
          <div className="flex flex-col gap-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="pf-pulse h-16 rounded-xl bg-slate-100" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<HistoryIcon />}
            title="No matching history"
            description={
              hasFilters
                ? "No changes match this combination of filters. Try widening the date range."
                : "As soon as assignments are created or edited, the immutable record appears here."
            }
            action={
              hasFilters ? (
                <Button size="sm" variant="outline" onClick={clearFilters}>
                  Clear filters
                </Button>
              ) : null
            }
          />
        ) : (
          <HistoryTimeline items={items} />
        )}
      </Card>

      {totalPages > 1 ? (
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>
            Page {page} of {totalPages} · {total} events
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
    </div>
  );
}
