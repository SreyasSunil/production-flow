"use client";

import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Avatar } from "@/components/ui/controls";
import { useExpiringDocuments } from "@/lib/queries";
import { formatDate } from "@/lib/dates";
import { DocumentStatusChip, documentName } from "@/components/team/documents-panel";

/** Department-wide list of documents that have expired or expire within 60 days. Hidden when there are none. */
export function ExpiringDocumentsCard() {
  const { data } = useExpiringDocuments();
  const items = data?.items ?? [];
  if (!items.length) return null;
  const expired = items.filter((item) => item.status === "expired").length;

  return (
    <Card className="overflow-hidden border-amber-200">
      <div className="flex items-center gap-2 border-b border-amber-100 bg-amber-50 px-4 py-2.5 text-[12px] text-amber-900">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
        <span className="font-semibold">Documents needing renewal</span>
        <span className="text-amber-700">
          {expired ? `${expired} expired · ` : ""}
          {items.length - expired} expiring within {data?.days} days
        </span>
      </div>
      <div className="flex max-h-64 flex-col divide-y divide-slate-100 overflow-y-auto">
        {items.map((item) => (
          <Link
            key={item.id}
            href={`/team/${item.employeeId}`}
            className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 hover:bg-slate-50"
          >
            <Avatar name={item.employeeName} color={item.employeeColor} size="sm" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13px] font-medium text-slate-800">{item.employeeName}</div>
              <div className="truncate text-[11px] text-slate-500">
                {documentName(item)} · {item.expiresOn ? formatDate(item.expiresOn) : ""}
              </div>
            </div>
            <DocumentStatusChip status={item.status} days={item.daysToExpiry} />
          </Link>
        ))}
      </div>
    </Card>
  );
}
