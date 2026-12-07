import Link from "next/link";
import { ArrowRight, Clock, Lock, UserRound } from "lucide-react";
import { ChangeBadge } from "@/components/status";
import { Avatar } from "@/components/ui/controls";
import { formatDateTime, formatRange } from "@/lib/dates";
import type { HistoryEvent } from "@/lib/types";
import { cn } from "@/lib/utils";

export function historyDifferences(event: HistoryEvent): string[] {
  const lines: string[] = [];
  if (event.previousEmployeeName !== event.newEmployeeName && (event.previousEmployeeName || event.newEmployeeName)) {
    lines.push(`Team: ${event.previousEmployeeName ?? "—"} → ${event.newEmployeeName ?? "—"}`);
  }
  if (event.previousRoleName !== event.newRoleName && (event.previousRoleName || event.newRoleName)) {
    lines.push(`Role: ${event.previousRoleName ?? "—"} → ${event.newRoleName ?? "—"}`);
  }
  if (event.previousStartDate !== event.newStartDate || event.previousEndDate !== event.newEndDate) {
    const before =
      event.previousStartDate && event.previousEndDate
        ? formatRange(event.previousStartDate, event.previousEndDate)
        : "—";
    const after =
      event.newStartDate && event.newEndDate ? formatRange(event.newStartDate, event.newEndDate) : "—";
    lines.push(`Dates: ${before} → ${after}`);
  }
  if (event.previousStatus !== event.newStatus && (event.previousStatus || event.newStatus)) {
    lines.push(`Status: ${event.previousStatus ?? "—"} → ${event.newStatus ?? "—"}`);
  }
  if (event.previousNotes !== event.newNotes) {
    lines.push("Notes updated");
  }
  return lines;
}

export function HistoryTimeline({
  items,
  showProject = true,
  className,
}: {
  items: HistoryEvent[];
  showProject?: boolean;
  className?: string;
}) {
  if (!items.length) {
    return (
      <div className="flex flex-col items-center gap-1.5 rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-6 py-12 text-center">
        <Lock className="h-5 w-5 text-slate-300" />
        <p className="text-sm font-medium text-slate-700">No recorded changes</p>
        <p className="text-xs text-slate-500">Assignment changes will appear here, permanently.</p>
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col", className)}>
      {items.map((event, index) => {
        const differences = historyDifferences(event);
        return (
          <div key={event.id} className="flex gap-3">
            <div className="flex flex-col items-center">
              <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-indigo-400 ring-4 ring-indigo-50" />
              {index < items.length - 1 ? <span className="my-1 w-px flex-1 bg-slate-100" /> : null}
            </div>
            <div className="min-w-0 flex-1 pb-4">
              <div className="flex flex-wrap items-center gap-1.5">
                <ChangeBadge type={event.changeType} />
                {showProject ? (
                  <>
                    <Link
                      href={`/projects/${event.projectId}`}
                      className="truncate text-[12px] font-medium text-slate-800 hover:text-indigo-700"
                    >
                      {event.projectName}
                    </Link>
                    <span className="text-[11px] text-slate-400">·</span>
                  </>
                ) : null}
                <Link
                  href={`/team/${event.employeeId}`}
                  className="truncate text-[12px] font-medium text-indigo-600 hover:text-indigo-700"
                >
                  {event.employeeName}
                </Link>
                {event.overrideConflicts ? (
                  <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-amber-700 ring-1 ring-inset ring-amber-200">
                    Override
                  </span>
                ) : null}
              </div>

              {differences.length ? (
                <div className="mt-1 flex flex-col gap-0.5">
                  {differences.map((line) => (
                    <div key={line} className="flex items-center gap-1.5 text-[11px] text-slate-600">
                      <ArrowRight className="h-3 w-3 shrink-0 text-slate-300" />
                      <span>{line}</span>
                    </div>
                  ))}
                </div>
              ) : null}

              {event.reason ? (
                <div className="mt-1.5 rounded-lg border border-slate-100 bg-slate-50/80 px-2.5 py-1.5 text-[11px] italic leading-relaxed text-slate-600">
                  “{event.reason}”
                </div>
              ) : null}

              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px] text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <UserRound className="h-3 w-3" /> {event.changedByName ?? "System"}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3 w-3" /> {formatDateTime(event.changedAt, "dd MMM yyyy, HH:mm")}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Lock className="h-3 w-3" /> Immutable
                </span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function HistoryEventMini({ event }: { event: HistoryEvent }) {
  return (
    <div className="flex items-start gap-2.5 py-2">
      <Avatar name={event.employeeName} color={event.employeeColor} size="xs" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-[12px] font-medium text-slate-800">{event.employeeName}</span>
          <ChangeBadge type={event.changeType} />
        </div>
        <div className="truncate text-[10px] text-slate-500">
          {event.projectName} · {formatDateTime(event.changedAt, "dd MMM, HH:mm")}
        </div>
      </div>
    </div>
  );
}
