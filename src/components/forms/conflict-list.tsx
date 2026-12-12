"use client";

import { AlertTriangle, Info, ShieldAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Conflict } from "@/lib/types";

/** Problems found by a check, most serious first: red blocks, amber warns, blue informs. */
export function ConflictList({ conflicts }: { conflicts: Conflict[] }) {
  return (
    <div className="flex flex-col gap-1.5">
      {conflicts.map((conflict, index) => (
        <div
          key={index}
          className={cn(
            "flex items-start gap-2 rounded-lg border px-2.5 py-1.5 text-[11px]",
            conflict.severity === "error"
              ? "border-rose-200 bg-rose-50 text-rose-700"
              : conflict.severity === "warning"
                ? "border-amber-200 bg-amber-50 text-amber-700"
                : "border-sky-200 bg-sky-50 text-sky-700",
          )}
        >
          {conflict.severity === "error" ? (
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          ) : conflict.severity === "warning" ? (
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          ) : (
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          )}
          <span>{conflict.message}</span>
        </div>
      ))}
    </div>
  );
}
