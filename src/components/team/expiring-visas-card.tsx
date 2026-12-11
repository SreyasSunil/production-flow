"use client";

import Link from "next/link";
import { Plane } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Avatar } from "@/components/ui/controls";
import { useExpiringVisas } from "@/lib/queries";
import { formatDate } from "@/lib/dates";
import { DocumentStatusChip } from "@/components/team/documents-panel";

/**
 * Visas that have expired or are inside their own type's warning window, for the crew this login
 * looks after. Hidden when there are none, so it only appears when someone needs to act.
 */
export function ExpiringVisasCard() {
  const { data } = useExpiringVisas();
  const items = data?.items ?? [];
  if (!items.length) return null;
  const expired = items.filter((item) => item.status === "expired").length;

  return (
    <Card className="overflow-hidden border-rose-200 dark:border-rose-400/30">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 border-b border-rose-100 bg-rose-50 px-4 py-2.5 text-[12px] text-rose-900 dark:border-rose-400/20 dark:bg-rose-500/10 dark:text-rose-200">
        <Plane className="h-3.5 w-3.5 shrink-0" aria-hidden />
        <span className="font-semibold">Visas needing attention</span>
        <span className="text-rose-700 dark:text-rose-300">
          {expired ? `${expired} expired · ` : ""}
          {items.length - expired} due soon
        </span>
      </div>
      <div className="flex max-h-64 flex-col divide-y divide-slate-100 overflow-y-auto">
        {items.map((item) => (
          <Link
            key={item.id}
            href={`/team/${item.employeeId}?tab=visas`}
            className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 hover:bg-slate-50"
          >
            <Avatar name={item.employeeName} color={item.employeeColor} size="sm" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13px] font-medium text-slate-800">{item.employeeName}</div>
              <div className="truncate text-[11px] text-slate-500">
                {item.visaTypeName}
                {item.dueKind === "re_entry" ? " · re-entry by " : " · expires "}
                {item.dueDate ? formatDate(item.dueDate) : ""}
                {` · ${item.departmentName}`}
                {item.branchName ? ` · ${item.branchName}` : ""}
              </div>
            </div>
            <DocumentStatusChip status={item.status} days={item.daysToExpiry} reEntry={item.dueKind === "re_entry"} />
          </Link>
        ))}
      </div>
    </Card>
  );
}
