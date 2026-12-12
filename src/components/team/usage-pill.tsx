"use client";

import { cn } from "@/lib/utils";
import type { VisaDayUsage } from "@/lib/types";

function usageLabel(usage: VisaDayUsage | null) {
  if (!usage || usage.allowedDays === null) return null;
  return `${usage.usedDays} of ${usage.allowedDays} days`;
}

/** "34 of 90 days" on a visa, green / amber / red by how close it is to the limit. */
export function UsagePill({ usage }: { usage: VisaDayUsage | null }) {
  const label = usageLabel(usage);
  if (!usage || !label) return <span className="text-xs text-slate-400">Not counted</span>;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold",
        usage.status === "over"
          ? "bg-rose-50 text-rose-700 ring-1 ring-rose-200"
          : usage.status === "low"
            ? "bg-amber-50 text-amber-700 ring-1 ring-amber-200"
            : "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200",
      )}
      title={
        usage.status === "over"
          ? "More days planned than the visa allows."
          : `${usage.remainingDays} day${usage.remainingDays === 1 ? "" : "s"} left after the planned trips.`
      }
    >
      {label}
    </span>
  );
}
