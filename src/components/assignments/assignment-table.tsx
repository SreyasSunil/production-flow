"use client";

import * as React from "react";
import Link from "next/link";
import { CalendarDays, MoreHorizontal, Pencil, Replace, ShieldAlert, Star, UserX } from "lucide-react";
import { Avatar } from "@/components/ui/controls";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { AssignmentStatusBadge, RoleChip } from "@/components/status";
import { EmptyState } from "@/components/ui/layout-bits";
import { formatRange } from "@/lib/dates";
import type { AssignmentRow } from "@/lib/types";
import { cn } from "@/lib/utils";

export function AssignmentTable({
  items,
  showProject = false,
  onEdit,
  onReplace,
  onCancel,
  emptyTitle = "No one scheduled yet",
  emptyDescription = "Schedule team members to build this production's schedule.",
  emptyAction,
}: {
  items: AssignmentRow[];
  showProject?: boolean;
  onEdit?: (assignment: AssignmentRow) => void;
  onReplace?: (assignment: AssignmentRow) => void;
  onCancel?: (assignment: AssignmentRow) => void;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: React.ReactNode;
}) {
  if (!items.length) {
    return (
      <EmptyState
        icon={<CalendarDays />}
        title={emptyTitle}
        description={emptyDescription}
        action={emptyAction}
        compact
      />
    );
  }

  const sorted = [...items].sort((a, b) => {
    if (a.isLead !== b.isLead) return a.isLead ? -1 : 1;
    return a.employeeName.localeCompare(b.employeeName);
  });

  return (
    <div className="flex flex-col divide-y divide-slate-100">
      {sorted.map((assignment) => {
        const active = assignment.status !== "cancelled";
        return (
          <div
            key={assignment.id}
            className={cn(
              "group flex items-center gap-3 py-2.5 first:pt-0 last:pb-0",
              !active && "opacity-60",
            )}
          >
            <Avatar name={assignment.employeeName} color={assignment.employeeColor} size="md" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <Link
                  href={`/team/${assignment.employeeId}`}
                  className="truncate text-[13px] font-medium text-slate-800 hover:text-indigo-700"
                >
                  {assignment.employeeName}
                </Link>
                {assignment.isLead ? (
                  <span className="inline-flex items-center gap-0.5 rounded bg-amber-50 px-1 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-amber-700 ring-1 ring-inset ring-amber-200">
                    <Star className="h-2.5 w-2.5 fill-amber-500 text-amber-500" /> Lead
                  </span>
                ) : null}
                {assignment.overrideConflicts ? (
                  <span
                    title={assignment.overrideReason ?? "Conflict override recorded"}
                    className="inline-flex items-center gap-0.5 rounded bg-rose-50 px-1 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-rose-600 ring-1 ring-inset ring-rose-200"
                  >
                    <ShieldAlert className="h-2.5 w-2.5" /> Override
                  </span>
                ) : null}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                <RoleChip name={assignment.designationName} color={assignment.designationColor} />
                {showProject ? (
                  <>
                    <Link
                      href={`/projects/${assignment.projectId}`}
                      className="max-w-[220px] truncate font-medium text-slate-600 hover:text-indigo-700"
                    >
                      {assignment.projectCode} · {assignment.projectName}
                    </Link>
                    <span>·</span>
                  </>
                ) : null}
                <span className="inline-flex items-center gap-1">
                  <CalendarDays className="h-3 w-3" />
                  {formatRange(assignment.startDate, assignment.endDate)}
                </span>
                {assignment.notes ? (
                  <>
                    <span>·</span>
                    <span className="max-w-[220px] truncate text-slate-400">{assignment.notes}</span>
                  </>
                ) : null}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <AssignmentStatusBadge status={assignment.status} />
              {onEdit || onReplace || onCancel ? (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      aria-label="Assignment actions"
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {onEdit ? (
                      <DropdownMenuItem onSelect={() => onEdit(assignment)}>
                        <Pencil className="h-4 w-4" /> Edit assignment
                      </DropdownMenuItem>
                    ) : null}
                    {onReplace && active ? (
                      <DropdownMenuItem onSelect={() => onReplace(assignment)}>
                        <Replace className="h-4 w-4" /> Replace team
                      </DropdownMenuItem>
                    ) : null}
                    {onCancel && active ? (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem destructive onSelect={() => onCancel(assignment)}>
                          <UserX className="h-4 w-4" /> Remove from project
                        </DropdownMenuItem>
                      </>
                    ) : null}
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}
