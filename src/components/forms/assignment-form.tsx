"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Info, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox, Switch } from "@/components/ui/controls";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { FormActions, FormError, FormGrid } from "@/components/forms/form-utils";
import { Spinner } from "@/components/ui/layout-bits";
import { apiFetch, ApiError, queryKeys, toQuery } from "@/lib/client";
import { useLookups } from "@/lib/queries";
import { ASSIGNMENT_STATUSES, ASSIGNMENT_STATUS_META, type AssignmentStatus } from "@/lib/constants";
import type { AssignmentRow, Conflict } from "@/lib/types";
import { useSession } from "@/components/shell/session";
import { cn } from "@/lib/utils";
import { todayDateOnly, addDaysOnly } from "@/lib/dates";

export function AssignmentForm({
  assignment,
  defaultProjectId,
  defaultEmployeeId,
  defaultDesignationId,
  onSuccess,
  onCancel,
}: {
  assignment?: AssignmentRow;
  defaultProjectId?: string;
  defaultEmployeeId?: string;
  defaultDesignationId?: string;
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const user = useSession();
  const queryClient = useQueryClient();
  const { data: lookups } = useLookups();
  const [error, setError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});

  const today = todayDateOnly();
  const [form, setForm] = React.useState({
    projectId: assignment?.projectId ?? defaultProjectId ?? "",
    employeeId: assignment?.employeeId ?? defaultEmployeeId ?? "",
    designationId: assignment?.designationId ?? defaultDesignationId ?? "",
    startDate: assignment?.startDate ?? today,
    endDate: assignment?.endDate ?? addDaysOnly(today, 2),
    status: assignment?.status ?? "planned",
    isLead: assignment?.isLead ?? false,
    notes: assignment?.notes ?? "",
    overrideConflicts: assignment?.overrideConflicts ?? false,
    overrideReason: assignment?.overrideReason ?? "",
  });

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((previous) => ({ ...previous, [key]: value }));
  }

  // Default the designation to the selected team member's home designation.
  React.useEffect(() => {
    if (!lookups || assignment) return;
    const employee = lookups.employees.find((item) => item.id === form.employeeId);
    if (employee) {
      setForm((previous) =>
        previous.designationId ? previous : { ...previous, designationId: employee.designationId },
      );
    }
  }, [form.employeeId, lookups, assignment]);

  const canCheck =
    !!form.projectId && !!form.employeeId && !!form.startDate && !!form.endDate && form.startDate <= form.endDate;

  const conflictQuery = useQuery({
    queryKey: ["conflict-preview", form.projectId, form.employeeId, form.startDate, form.endDate, assignment?.id],
    queryFn: () =>
      apiFetch<{ conflicts: Conflict[]; canOverride: boolean }>(
        `/api/assignments/conflicts${toQuery({
          projectId: form.projectId,
          employeeId: form.employeeId,
          startDate: form.startDate,
          endDate: form.endDate,
          excludeAssignmentId: assignment?.id,
        })}`,
      ),
    enabled: canCheck,
    staleTime: 5_000,
  });

  const conflicts = conflictQuery.data?.conflicts ?? [];
  const blocking = conflicts.filter((conflict) => conflict.severity === "error");
  const canOverride = user.permissions.includes("assignments.override_conflicts");

  const mutation = useMutation({
    mutationFn: () => {
      const payload = {
        projectId: form.projectId,
        employeeId: form.employeeId,
        designationId: form.designationId,
        startDate: form.startDate,
        endDate: form.endDate,
        status: form.status,
        isLead: form.isLead,
        notes: form.notes || null,
        overrideConflicts: form.overrideConflicts,
        overrideReason: form.overrideReason || null,
      };
      if (assignment) {
        return apiFetch(`/api/assignments/${assignment.id}`, {
          method: "PATCH",
          body: { ...payload, expectedVersion: assignment.version },
        });
      }
      return apiFetch("/api/assignments", { method: "POST", body: payload });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["assignments"] });
      queryClient.invalidateQueries({ queryKey: ["calendar"] });
      queryClient.invalidateQueries({ queryKey: ["history"] });
      queryClient.invalidateQueries({ queryKey: queryKeys.overview });
      queryClient.invalidateQueries({ queryKey: ["project", form.projectId] });
      queryClient.invalidateQueries({ queryKey: queryKeys.employee(form.employeeId) });
      onSuccess();
    },
    onError: (caught) => {
      if (caught instanceof ApiError) {
        setError(caught.message);
        if (caught.details) {
          setFieldErrors(
            Object.fromEntries(caught.details.filter((detail) => detail.path).map((detail) => [detail.path!, detail.message])),
          );
        }
      } else setError("Unable to save this assignment.");
    },
  });

  const blocked = blocking.length > 0 && !(form.overrideConflicts && canOverride);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        setFieldErrors({});
        mutation.mutate();
      }}
      className="flex flex-col gap-4"
    >
      <FormError message={error} />
      <FormGrid>
        <Field label="Project" required error={fieldErrors.projectId} className="sm:col-span-2">
          <Select
            value={form.projectId}
            onChange={(event) => set("projectId", event.target.value)}
            disabled={!!assignment}
          >
            <option value="">Select project</option>
            {lookups?.projects
              .filter((project) => !project.archivedAt)
              .map((project) => (
                <option key={project.id} value={project.id}>
                  {project.projectCode} · {project.name}
                </option>
              ))}
          </Select>
        </Field>
        <Field label="Team member" required error={fieldErrors.employeeId}>
          <Select value={form.employeeId} onChange={(event) => set("employeeId", event.target.value)}>
            <option value="">Select a person</option>
            {lookups?.employees.map((employee) => (
              <option key={employee.id} value={employee.id}>
                {employee.name} — {employee.designationName}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Role on project" required error={fieldErrors.designationId}>
          <Select value={form.designationId} onChange={(event) => set("designationId", event.target.value)}>
            <option value="">Select designation</option>
            {lookups?.designations.map((designation) => (
              <option key={designation.id} value={designation.id}>
                {designation.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Start date" required error={fieldErrors.startDate}>
          <Input type="date" value={form.startDate} onChange={(event) => set("startDate", event.target.value)} />
        </Field>
        <Field label="End date" required error={fieldErrors.endDate}>
          <Input type="date" value={form.endDate} onChange={(event) => set("endDate", event.target.value)} />
        </Field>
        <Field label="Assignment status">
          <Select value={form.status} onChange={(event) => set("status", event.target.value as AssignmentStatus)}>
            {ASSIGNMENT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {ASSIGNMENT_STATUS_META[status].label}
              </option>
            ))}
          </Select>
        </Field>
        <div className="flex items-end">
          <label className="flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 text-xs text-slate-700">
            <Checkbox checked={form.isLead} onCheckedChange={(value) => set("isLead", !!value)} />
            Lead on this project
          </label>
        </div>
      </FormGrid>

      <Field label="Notes">
        <Textarea
          value={form.notes}
          onChange={(event) => set("notes", event.target.value)}
          placeholder="Call times, reporting instructions, equipment responsibilities…"
          rows={3}
        />
      </Field>

      <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
        <div className="mb-2 flex items-center justify-between">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Conflict check
          </div>
          {conflictQuery.isFetching ? <Spinner /> : null}
        </div>

        {!canCheck ? (
          <p className="text-xs text-slate-500">Select a project, team member and valid dates to check availability.</p>
        ) : conflicts.length === 0 ? (
          <div className="flex items-center gap-2 text-xs text-emerald-700">
            <CheckCircle2 className="h-4 w-4" />
            No conflicts — this allocation is clear.
          </div>
        ) : (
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
            {blocking.length > 0 ? (
              <div className="mt-1 rounded-lg border border-slate-200 bg-white p-2.5">
                {canOverride ? (
                  <>
                    <label className="flex items-center justify-between gap-3">
                      <span className="text-[11px] font-medium text-slate-700">
                        Override blocking conflicts (recorded with justification)
                      </span>
                      <Switch
                        checked={form.overrideConflicts}
                        onCheckedChange={(value) => set("overrideConflicts", value)}
                      />
                    </label>
                    {form.overrideConflicts ? (
                      <Textarea
                        value={form.overrideReason}
                        onChange={(event) => set("overrideReason", event.target.value)}
                        placeholder="Explain the business reason for overriding these conflicts…"
                        rows={2}
                        className="mt-2 text-xs"
                      />
                    ) : null}
                  </>
                ) : (
                  <p className="flex items-center gap-1.5 text-[11px] text-rose-700">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    You do not have permission to override conflicts. Resolve them or ask a manager.
                  </p>
                )}
              </div>
            ) : null}
          </div>
        )}
      </div>

      <FormActions
        onCancel={onCancel}
        pending={mutation.isPending}
        disabled={blocked}
        submitLabel={assignment ? "Save assignment" : "Create assignment"}
      >
        {blocked ? (
          <span className="mr-auto flex items-center gap-1.5 text-[11px] text-rose-600">
            <ShieldAlert className="h-3.5 w-3.5" /> Resolve or override conflicts to continue
          </span>
        ) : null}
      </FormActions>
    </form>
  );
}
