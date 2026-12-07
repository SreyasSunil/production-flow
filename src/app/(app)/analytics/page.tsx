"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  CalendarRange,
  ClipboardCheck,
  Printer,
  TrendingUp,
  UserCheck,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Avatar, Progress } from "@/components/ui/controls";
import { EmptyState, PageHeader, StatCard } from "@/components/ui/layout-bits";
import { ExportLink } from "@/components/export-buttons";
import {
  AllocationBarChart,
  ChangeAreaChart,
  CompletedVolumeChart,
  StatusDonut,
} from "@/components/charts";
import { useAnalytics } from "@/lib/queries";
import { useSession } from "@/components/shell/session";
import { can } from "@/components/shell/nav-config";
import { addDaysOnly, formatDate, todayDateOnly } from "@/lib/dates";
import { CHANGE_TYPE_META } from "@/lib/constants";
import { cn } from "@/lib/utils";

const RANGE_PRESETS = [
  { label: "30 days", days: 30 },
  { label: "90 days", days: 90 },
  { label: "6 months", days: 182 },
  { label: "12 months", days: 365 },
];

export default function AnalyticsPage() {
  const user = useSession();
  const today = todayDateOnly();
  const [from, setFrom] = React.useState(addDaysOnly(today, -90));
  const [to, setTo] = React.useState(addDaysOnly(today, 90));
  const [activePreset, setActivePreset] = React.useState("90 days");

  const filters = React.useMemo(() => ({ from, to }), [from, to]);
  const { data, isLoading, isFetching, isError, refetch } = useAnalytics(filters);

  function applyPreset(label: string, days: number) {
    setActivePreset(label);
    setFrom(addDaysOnly(today, -Math.round(days / 2)));
    setTo(addDaysOnly(today, Math.round(days / 2)));
  }

  const kpis = data?.kpis;
  const utilisation = data?.utilisation ?? [];
  const overloaded = utilisation.filter((row) => row.utilisation > 90);
  const changeTotal = data?.changeBreakdown.reduce((sum, row) => sum + row.count, 0) ?? 0;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Insights"
        title="Analytics"
        description="Utilisation, assignment volume and staffing trends across the production slate."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" /> Print
            </Button>
            {can(user, "exports.run") ? <ExportLink href="/api/export/projects" label="Export projects" /> : null}
          </>
        }
      />

      <Card className="p-3">
        <div className="flex flex-wrap items-center gap-2">
          <CalendarRange className="h-3.5 w-3.5 text-slate-400" />
          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Window</span>
          <Input
            type="date"
            value={from}
            onChange={(event) => {
              setFrom(event.target.value);
              setActivePreset("");
            }}
            className="h-8 w-[150px] text-xs"
          />
          <span className="text-xs text-slate-400">to</span>
          <Input
            type="date"
            value={to}
            onChange={(event) => {
              setTo(event.target.value);
              setActivePreset("");
            }}
            className="h-8 w-[150px] text-xs"
          />
          <div className="flex items-center rounded-lg border border-slate-200 bg-white p-0.5">
            {RANGE_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => applyPreset(preset.label, preset.days)}
                className={cn(
                  "rounded-md px-2 py-1 text-[11px] font-medium transition-colors",
                  activePreset === preset.label
                    ? "bg-slate-900 text-white"
                    : "text-slate-500 hover:bg-slate-100 hover:text-slate-800",
                )}
              >
                {preset.label}
              </button>
            ))}
          </div>
          {isFetching && !isLoading ? <span className="pf-spin text-slate-400" /> : null}
          <span className="ml-auto text-[11px] text-slate-400">
            {formatDate(from, "dd MMM yyyy")} → {formatDate(to, "dd MMM yyyy")}
          </span>
        </div>
      </Card>

      {isError ? (
        <Card className="p-6 text-sm text-rose-600">
          Failed to load analytics.{" "}
          <button className="font-medium underline" onClick={() => refetch()}>
            Retry
          </button>
        </Card>
      ) : isLoading || !data || !kpis ? (
        <div className="grid gap-3">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="pf-pulse h-24 rounded-xl bg-slate-100" />
            ))}
          </div>
          <div className="pf-pulse h-72 rounded-xl bg-slate-100" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard
              label="Projects in window"
              value={kpis.projects}
              hint={`${kpis.avgStaffPerProject} people per production`}
              icon={<ClipboardCheck />}
              accent="indigo"
            />
            <StatCard
              label="Assignments"
              value={kpis.assignments}
              hint={`${kpis.people} people scheduled`}
              icon={<Users />}
              accent="sky"
            />
            <StatCard
              label="Avg utilisation"
              value={`${kpis.utilisation}%`}
              hint={overloaded.length ? `${overloaded.length} people above 90%` : "Healthy capacity spread"}
              icon={<TrendingUp />}
              accent={kpis.utilisation > 85 ? "amber" : "emerald"}
            />
            <StatCard
              label="Conflicts"
              value={kpis.conflicts}
              hint={kpis.conflicts ? "Overlaps and leave clashes to resolve" : "No scheduling conflicts"}
              icon={<AlertTriangle />}
              accent={kpis.conflicts ? "rose" : "emerald"}
            />
          </div>

          <div className="grid gap-4 xl:grid-cols-3">
            <Card className="xl:col-span-2">
              <CardHeader>
                <CardTitle>Production volume</CardTitle>
                <CardDescription>Projects started, assignments booked and productions completed</CardDescription>
              </CardHeader>
              <CardContent>
                <CompletedVolumeChart data={data.monthlyVolume} height={260} />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Status mix</CardTitle>
                <CardDescription>Productions in the selected window</CardDescription>
              </CardHeader>
              <CardContent>
                {data.statusBreakdown.length ? (
                  <StatusDonut data={data.statusBreakdown} height={190} />
                ) : (
                  <EmptyState compact title="No productions in range" icon={<CalendarRange />} />
                )}
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Allocation by designation</CardTitle>
                <CardDescription>How assignments distribute across roles</CardDescription>
              </CardHeader>
              <CardContent>
                {data.designationAllocation.length ? (
                  <AllocationBarChart
                    data={data.designationAllocation.map((row) => ({
                      name: row.name,
                      count: row.count,
                      color: row.color,
                    }))}
                    height={260}
                  />
                ) : (
                  <EmptyState compact title="No assignments in range" icon={<Users />} />
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Change activity</CardTitle>
                <CardDescription>
                  {kpis.changes} recorded change{kpis.changes === 1 ? "" : "s"} across {changeTotal || 0} event
                  {changeTotal === 1 ? "" : "s"}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <ChangeAreaChart data={data.changeVolume} height={150} />
                <div className="flex flex-wrap gap-1.5">
                  {data.changeBreakdown.length ? (
                    data.changeBreakdown.map((row) => (
                      <span
                        key={row.changeType}
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-medium ring-1 ring-inset",
                          CHANGE_TYPE_META[row.changeType]?.badge ?? "bg-slate-100 text-slate-600 ring-slate-200",
                        )}
                      >
                        {CHANGE_TYPE_META[row.changeType]?.label ?? row.changeType} · {row.count}
                      </span>
                    ))
                  ) : (
                    <span className="text-[11px] text-slate-400">No assignment changes recorded in this window.</span>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 xl:grid-cols-3">
            <Card className="xl:col-span-2">
              <CardHeader className="flex-row items-center justify-between">
                <div>
                  <CardTitle>Team utilisation</CardTitle>
                  <CardDescription>Booked days as a share of available capacity</CardDescription>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-medium text-rose-600 ring-1 ring-inset ring-rose-100">
                  <AlertTriangle className="h-3 w-3" /> {overloaded.length} overloaded
                </span>
              </CardHeader>
              <CardContent>
                {utilisation.length === 0 ? (
                  <EmptyState compact title="No utilisation data" icon={<UserCheck />} />
                ) : (
                  <div className="pf-scroll flex max-h-[420px] flex-col divide-y divide-slate-100 overflow-y-auto">
                    {utilisation
                      .slice()
                      .sort((a, b) => b.utilisation - a.utilisation)
                      .map((row) => (
                        <div key={row.employeeId} className="flex items-center gap-3 py-2 first:pt-0 last:pb-0">
                          <Avatar name={row.name} color={row.color} size="sm" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <Link
                                href={`/team/${row.employeeId}`}
                                className="truncate text-[12px] font-medium text-slate-800 hover:text-indigo-700"
                              >
                                {row.name}
                              </Link>
                              <span
                                className={cn(
                                  "shrink-0 text-[11px] font-semibold",
                                  row.utilisation > 90
                                    ? "text-rose-600"
                                    : row.utilisation > 70
                                      ? "text-amber-600"
                                      : "text-emerald-600",
                                )}
                              >
                                {row.utilisation}%
                              </span>
                            </div>
                            <div className="mt-1 flex items-center gap-2">
                              <Progress
                                value={Math.min(row.utilisation, 100)}
                                barClassName={
                                  row.utilisation > 90
                                    ? "bg-rose-500"
                                    : row.utilisation > 70
                                      ? "bg-amber-500"
                                      : "bg-emerald-500"
                                }
                                className="flex-1"
                              />
                              <span className="w-28 shrink-0 truncate text-right text-[10px] text-slate-400">
                                {row.designationName}
                              </span>
                            </div>
                            <div className="mt-0.5 text-[10px] text-slate-400">
                              {row.assignedDays} of {row.capacityDays} days booked
                            </div>
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <div className="flex flex-col gap-4">
              <Card>
                <CardHeader>
                  <CardTitle>Top productions</CardTitle>
                  <CardDescription>By assignment days in the window</CardDescription>
                </CardHeader>
                <CardContent>
                  {data.topProjects.length === 0 ? (
                    <EmptyState compact title="No production activity" icon={<ClipboardCheck />} />
                  ) : (
                    <div className="flex flex-col divide-y divide-slate-100">
                      {data.topProjects.slice(0, 6).map((project) => (
                        <Link
                          key={project.projectId}
                          href={`/projects/${project.projectId}`}
                          className="group flex items-center gap-2 py-2 first:pt-0 last:pb-0"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[12px] font-medium text-slate-800 group-hover:text-indigo-700">
                              {project.name}
                            </div>
                            <div className="font-mono text-[10px] text-slate-400">{project.code}</div>
                          </div>
                          <div className="text-right">
                            <div className="text-[12px] font-semibold text-slate-700">{project.assignmentDays}d</div>
                            <div className="text-[10px] text-slate-400">{project.headcount} people</div>
                          </div>
                          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-300 group-hover:text-indigo-500" />
                        </Link>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Open positions</CardTitle>
                  <CardDescription>Requests still to be filled</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-lg font-bold text-amber-600">
                      {kpis.openPositions}
                    </span>
                    <p className="text-[12px] text-slate-500">
                      {kpis.openPositions
                        ? "Staffing requirements are still open on active productions."
                        : "Every staffing requirement is currently filled."}
                    </p>
                  </div>
                  <Link
                    href="/projects"
                    className="mt-3 inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 hover:text-indigo-700"
                  >
                    Review productions <ArrowUpRight className="h-3 w-3" />
                  </Link>
                </CardContent>
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
