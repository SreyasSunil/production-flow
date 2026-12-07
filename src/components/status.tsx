import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import {
  ASSIGNMENT_STATUS_META,
  EMPLOYEE_STATUS_META,
  PRIORITY_META,
  PROJECT_STATUS_META,
  CHANGE_TYPE_META,
  type AssignmentStatus,
  type ChangeType,
  type EmployeeStatus,
  type Priority,
  type ProjectStatus,
} from "@/lib/constants";
import { AlertTriangle, Info, ShieldAlert, Sparkles } from "lucide-react";

export function StatusBadge({ status, className }: { status: ProjectStatus; className?: string }) {
  const meta = PROJECT_STATUS_META[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset",
        meta.badge,
        className,
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", meta.dot)} />
      {meta.label}
    </span>
  );
}

export function AssignmentStatusBadge({ status, className }: { status: AssignmentStatus; className?: string }) {
  const meta = ASSIGNMENT_STATUS_META[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset",
        meta.badge,
        className,
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", meta.dot)} />
      {meta.label}
    </span>
  );
}

export function EmployeeStatusBadge({ status, className }: { status: EmployeeStatus; className?: string }) {
  const meta = EMPLOYEE_STATUS_META[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset",
        meta.badge,
        className,
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", meta.dot)} />
      {meta.label}
    </span>
  );
}

export function PriorityBadge({ priority, className }: { priority: Priority; className?: string }) {
  const meta = PRIORITY_META[priority];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ring-1 ring-inset",
        meta.badge,
        className,
      )}
    >
      {meta.label}
    </span>
  );
}

export function ChangeBadge({ type, className }: { type: ChangeType; className?: string }) {
  const meta = CHANGE_TYPE_META[type];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset",
        meta.badge,
        className,
      )}
    >
      {meta.label}
    </span>
  );
}

export function ConflictBadge({ count, className }: { count: number; className?: string }) {
  if (!count) return null;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-600 ring-1 ring-inset ring-rose-200",
        className,
      )}
    >
      <AlertTriangle className="h-3 w-3" />
      {count}
    </span>
  );
}

export function SeverityIcon({ severity }: { severity: "error" | "warning" | "info" }) {
  if (severity === "error") return <ShieldAlert className="h-4 w-4 text-rose-500" />;
  if (severity === "warning") return <AlertTriangle className="h-4 w-4 text-amber-500" />;
  return <Info className="h-4 w-4 text-sky-500" />;
}

export function RoleChip({ name, color, className }: { name: string; color?: string | null; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-1.5 py-0.5 text-[11px] font-medium",
        className,
      )}
      style={{
        borderColor: `${color ?? "#6366f1"}33`,
        backgroundColor: `${color ?? "#6366f1"}14`,
        color: color ?? "#4f46e5",
      }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color ?? "#6366f1" }} />
      {name}
    </span>
  );
}

export function LiveDot({ label = "Live", className }: { label?: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-[11px] font-medium text-rose-600", className)}>
      <span className="relative flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-60" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-rose-500" />
      </span>
      {label}
    </span>
  );
}

export function AiHint({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 text-[11px] text-indigo-600">
      <Sparkles className="h-3 w-3" />
      {children}
    </span>
  );
}
