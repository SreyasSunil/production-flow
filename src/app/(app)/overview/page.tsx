"use client";

import { ChartCardSkeleton, ListSkeleton, SkeletonRegion, StatGridSkeleton } from "@/components/skeletons";
import * as React from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CalendarRange,
  CheckCircle2,
  CircleDot,
  Clock,
  FolderKanban,
  Radio,
  UserMinus,
  UserRound,
  UsersRound,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar, Progress, Skeleton } from "@/components/ui/controls";
import { PageHeader, SectionHeader, StatCard, EmptyState } from "@/components/ui/layout-bits";
import { ChangeBadge, PriorityBadge, StatusBadge } from "@/components/status";
import { StatusDonut, VolumeChart } from "@/components/charts-lazy";
import { useOverview } from "@/lib/queries";
import { useSession } from "@/components/shell/session";
import { formatDate, formatDateTime, relativeFromToday, todayDateOnly } from "@/lib/dates";
import { percent } from "@/lib/utils";
import type { OverviewStats } from "@/lib/types";

export default function OverviewPage() {
  const user = useSession();
  const { data, isLoading, isError, refetch } = useOverview();
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow={formatDate(todayDateOnly(), "EEEE, dd MMMM yyyy")}
        title={`${greeting}, ${user.name.split(" ")[0]}`}
        description="Your workspace at a glance — productions in flight, people on the floor and anything that needs attention."
        actions={
          <>
            <Link href="/calendar">
              <Button variant="outline" size="sm">
                <CalendarRange className="h-3.5 w-3.5" /> Master calendar
              </Button>
            </Link>
            <Link href="/assignments?new=1">
              <Button size="sm">
                <Activity className="h-3.5 w-3.5" /> Schedule team
              </Button>
            </Link>
          </>
        }
      />

      {isError ? (
        <Card className="p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm text-rose-600">
              <AlertTriangle className="h-4 w-4" /> Could not load workspace data.
            </div>
            <Button size="sm" variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        </Card>
      ) : null}

      {isLoading || !data ? <OverviewSkeleton /> : <OverviewBody data={data} />}
    </div>
  );
}

function OverviewBody({ data }: { data: OverviewStats }) {
  const { kpis, liveProjects, upcoming, conflicts, gaps, recentChanges, workload, statusBreakdown, monthlyVolume } = data;
  const utilisation = kpis.totalPeople ? Math.round((kpis.bookedToday / kpis.totalPeople) * 100) : 0;

  return (
    <>
      <div className="pf-stagger grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard
          label="Active productions"
          value={kpis.activeProjects}
          hint={`${kpis.upcomingProjects} upcoming · ${kpis.completedProjects} completed`}
          icon={<FolderKanban />}
          accent="indigo"
        />
        <StatCard
          label="Live now"
          value={liveProjects.length}
          hint={liveProjects[0] ? liveProjects[0].name : "Nothing on stage right now"}
          icon={<Radio />}
          accent="rose"
        />
        <StatCard
          label="Team booked today"
          value={kpis.bookedToday}
          hint={`${utilisation}% of ${kpis.totalPeople} people deployed`}
          icon={<UsersRound />}
          accent="emerald"
        />
        <StatCard
          label="Schedule conflicts"
          value={kpis.conflicts}
          hint={kpis.conflicts ? "Needs review" : "All clear"}
          icon={<AlertTriangle />}
          accent={kpis.conflicts ? "rose" : "emerald"}
        />
        <StatCard
          label="Open positions"
          value={kpis.openPositions}
          hint={kpis.openPositions ? "Across active projects" : "Fully staffed"}
          icon={<UserMinus />}
          accent={kpis.openPositions ? "amber" : "emerald"}
        />
        <StatCard
          label="Available team"
          value={kpis.availablePeople}
          hint={`${kpis.totalPeople} people in the roster`}
          icon={<UserRound />}
          accent="sky"
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Production volume</CardTitle>
              <CardDescription>Projects and team assignments by month</CardDescription>
            </div>
            <Link href="/analytics" className="text-[11px] font-medium text-indigo-600 hover:text-indigo-700">
              Open analytics →
            </Link>
          </CardHeader>
          <CardContent>
            <VolumeChart data={monthlyVolume} height={238} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Status mix</CardTitle>
            <CardDescription>Where your productions currently sit</CardDescription>
          </CardHeader>
          <CardContent>
            {statusBreakdown.length ? (
              <StatusDonut data={statusBreakdown} height={196} />
            ) : (
              <EmptyState compact title="No projects yet" icon={<FolderKanban />} />
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Productions in flight</CardTitle>
              <CardDescription>Live now and starting soon</CardDescription>
            </div>
            <Link href="/projects" className="text-[11px] font-medium text-indigo-600 hover:text-indigo-700">
              All projects →
            </Link>
          </CardHeader>
          <CardContent>
            {[...liveProjects, ...upcoming].length === 0 ? (
              <EmptyState compact icon={<FolderKanban />} title="No productions scheduled" description="Create a project to start planning." />
            ) : (
              <div className="flex flex-col divide-y divide-slate-100">
                {[...liveProjects, ...upcoming].slice(0, 6).map((project) => {
                  const fill = percent(project.assignmentCount, project.requiredHeadcount || project.assignmentCount || 1);
                  return (
                    <Link
                      key={project.id}
                      href={`/projects/${project.id}`}
                      className="group flex items-center gap-3 py-2.5 first:pt-0 last:pb-0"
                    >
                      <span
                        className="h-9 w-1 shrink-0 rounded-full"
                        style={{ backgroundColor: project.color ?? "#6366f1" }}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-[13px] font-medium text-slate-800 group-hover:text-indigo-700">
                            {project.name}
                          </span>
                          <StatusBadge status={project.status} />
                          {project.priority === "critical" || project.priority === "high" ? (
                            <PriorityBadge priority={project.priority} />
                          ) : null}
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-500">
                          <span className="font-mono text-[10px] text-slate-400">{project.projectCode}</span>
                          <span>·</span>
                          <span>
                            {formatDate(project.startDate, "dd MMM")} → {formatDate(project.endDate, "dd MMM")}
                          </span>
                          <span>·</span>
                          <span>{project.client?.name ?? "Internal"}</span>
                        </div>
                      </div>
                      <div className="hidden w-32 shrink-0 sm:block">
                        <div className="mb-1 flex items-center justify-between text-[10px] text-slate-500">
                          <span>
                            {project.assignmentCount}/{project.requiredHeadcount || "—"} staffed
                          </span>
                          <span className="font-medium text-slate-700">{fill}%</span>
                        </div>
                        <Progress value={fill} barClassName={fill >= 100 ? "bg-emerald-500" : "bg-indigo-500"} />
                      </div>
                      <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-300 group-hover:text-indigo-500" />
                    </Link>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <div>
                <CardTitle>Schedule conflicts</CardTitle>
                <CardDescription>Double bookings &amp; leave collisions</CardDescription>
              </div>
              <Link href="/calendar" className="text-[11px] font-medium text-indigo-600 hover:text-indigo-700">
                Review
              </Link>
            </CardHeader>
            <CardContent>
              {conflicts.length === 0 ? (
                <div className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2.5 text-xs text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" /> No conflicts in the scheduling window.
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  {conflicts.slice(0, 3).map((conflict) => (
                    <div key={conflict.assignmentId} className="rounded-lg border border-rose-200 bg-rose-50/60 p-2.5">
                      <div className="flex items-center gap-1.5 text-[12px] font-medium text-rose-800">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{conflict.employeeName}</span>
                      </div>
                      <div className="mt-0.5 text-[11px] leading-snug text-rose-700/90">{conflict.message}</div>
                      <div className="mt-1 text-[10px] text-rose-500">{conflict.projectName}</div>
                    </div>
                  ))}
                  {conflicts.length > 3 ? (
                    <div className="text-[11px] text-slate-500">+{conflicts.length - 3} more conflicts</div>
                  ) : null}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <div>
                <CardTitle>Staffing gaps</CardTitle>
                <CardDescription>Requirements without people</CardDescription>
              </div>
              <Link href="/projects" className="text-[11px] font-medium text-indigo-600 hover:text-indigo-700">
                Fill
              </Link>
            </CardHeader>
            <CardContent>
              {gaps.length === 0 ? (
                <div className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2.5 text-xs text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" /> Every requirement is covered.
                </div>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {gaps.slice(0, 4).map((gap, index) => (
                    <div key={`${gap.projectId}-${gap.designationName}-${index}`}>
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="truncate font-medium text-slate-700">{gap.designationName}</span>
                        <span className="shrink-0 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">
                          {gap.filled}/{gap.required}
                        </span>
                      </div>
                      <div className="truncate text-[10px] text-slate-500">{gap.projectName}</div>
                      <Progress value={percent(gap.filled, gap.required)} className="mt-1" barClassName="bg-amber-400" />
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Recent assignment changes</CardTitle>
              <CardDescription>Every change is recorded — never silently overwritten</CardDescription>
            </div>
            <Link href="/history" className="text-[11px] font-medium text-indigo-600 hover:text-indigo-700">
              Full history →
            </Link>
          </CardHeader>
          <CardContent>
            {recentChanges.length === 0 ? (
              <EmptyState compact icon={<Clock />} title="No assignment changes yet" />
            ) : (
              <div className="flex flex-col">
                {recentChanges.slice(0, 6).map((event, index) => (
                  <div key={event.id} className="flex gap-3">
                    <div className="flex flex-col items-center">
                      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-indigo-400 ring-4 ring-indigo-50" />
                      {index < Math.min(recentChanges.length, 6) - 1 ? <span className="my-1 w-px flex-1 bg-slate-100" /> : null}
                    </div>
                    <div className="min-w-0 flex-1 pb-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <ChangeBadge type={event.changeType} />
                        <span className="text-[12px] font-medium text-slate-800">{event.employeeName}</span>
                        <span className="text-[11px] text-slate-400">on</span>
                        <Link href={`/projects/${event.projectId}`} className="truncate text-[12px] font-medium text-indigo-600 hover:text-indigo-700">
                          {event.projectName}
                        </Link>
                      </div>
                      <div className="mt-0.5 line-clamp-1 text-[11px] text-slate-500">
                        {event.reason ?? describeChange(event)}
                      </div>
                      <div className="mt-0.5 text-[10px] text-slate-400">
                        {event.changedByName ?? "System"} · {formatDateTime(event.changedAt, "dd MMM yyyy, HH:mm")}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Team workload</CardTitle>
              <CardDescription>Booked days over the next 90 days</CardDescription>
            </div>
            <Link href="/team" className="text-[11px] font-medium text-indigo-600 hover:text-indigo-700">
              Team →
            </Link>
          </CardHeader>
          <CardContent>
            {workload.length === 0 ? (
              <EmptyState compact icon={<UsersRound />} title="No allocations yet" />
            ) : (
              <div className="flex flex-col gap-2.5">
                {workload.slice(0, 6).map((person) => (
                  <div key={person.employeeId} className="flex items-center gap-2.5">
                    <Avatar name={person.name} color={person.color} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[12px] font-medium text-slate-800">{person.name}</span>
                        <span className="text-[10px] text-slate-500">{person.assignedDays}d</span>
                      </div>
                      <div className="truncate text-[10px] text-slate-400">{person.designationName}</div>
                      <Progress value={person.utilization} className="mt-1" barClassName={person.utilization > 90 ? "bg-rose-500" : person.utilization > 70 ? "bg-amber-500" : "bg-indigo-500"} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function describeChange(event: OverviewStats["recentChanges"][number]) {
  if (event.changeType === "reassigned") {
    return `${event.previousEmployeeName ?? "Unassigned"} → ${event.newEmployeeName ?? "Unassigned"}`;
  }
  if (event.previousStartDate || event.newStartDate) {
    return `${event.previousStartDate ?? "—"} → ${event.newStartDate ?? "—"}`;
  }
  return "Assignment updated.";
}

function OverviewSkeleton() {
  return (
    <SkeletonRegion label="Loading overview" className="flex flex-col gap-4">
      <StatGridSkeleton count={6} className="md:grid-cols-3 xl:grid-cols-6" />
      <div className="grid gap-4 xl:grid-cols-3">
        <ChartCardSkeleton className="xl:col-span-2" />
        <ChartCardSkeleton />
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <ChartCardSkeleton className="xl:col-span-2" height={180} />
        <div className="pf-card rounded-xl border border-slate-200/70 p-5">
          <ListSkeleton rows={5} />
        </div>
      </div>
    </SkeletonRegion>
  );
}
