"use client";

import * as React from "react";
import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function FormGrid({
  children,
  columns = 2,
  className,
}: {
  children: React.ReactNode;
  columns?: 1 | 2 | 3;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid gap-3.5",
        columns === 1 ? "grid-cols-1" : columns === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span>{message}</span>
    </div>
  );
}

export function FormActions({
  onCancel,
  submitLabel = "Save",
  pending,
  disabled,
  children,
}: {
  onCancel: () => void;
  submitLabel?: string;
  pending?: boolean;
  disabled?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-end gap-2 pt-1">
      {children}
      <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
        Cancel
      </Button>
      <Button type="submit" disabled={pending || disabled}>
        {pending ? "Saving…" : submitLabel}
      </Button>
    </div>
  );
}

export function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="mt-1 flex items-center gap-2">
      <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{children}</span>
      <span className="h-px flex-1 bg-slate-100" />
    </div>
  );
}

export function ColorField({
  value,
  onChange,
  label = "Colour",
}: {
  value: string;
  onChange: (value: string) => void;
  label?: string;
}) {
  const swatches = ["#4f46e5", "#0ea5e9", "#8b5cf6", "#f59e0b", "#10b981", "#ec4899", "#f97316", "#14b8a6"];
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-slate-700">{label}</span>
      <div className="flex items-center gap-1.5">
        {swatches.map((color) => (
          <button
            key={color}
            type="button"
            onClick={() => onChange(color)}
            className={cn(
              "h-6 w-6 rounded-full ring-2 ring-offset-2 transition-transform hover:scale-110",
              value.toLowerCase() === color ? "ring-slate-900" : "ring-transparent",
            )}
            style={{ backgroundColor: color }}
            aria-label={color}
          />
        ))}
        <input
          type="color"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-6 w-8 cursor-pointer rounded border border-slate-200 bg-white p-0.5"
          aria-label="Custom colour"
        />
      </div>
    </div>
  );
}
