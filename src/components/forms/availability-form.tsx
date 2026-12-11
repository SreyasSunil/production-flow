"use client";

import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { FormActions, FormError, FormGrid } from "@/components/forms/form-utils";
import { apiFetch, ApiError, queryKeys } from "@/lib/client";
import { useLookups } from "@/lib/queries";
import { AVAILABILITY_TYPE_LABELS } from "@/lib/constants";
import { todayDateOnly, addDaysOnly } from "@/lib/dates";

export function AvailabilityForm({
  defaultEmployeeId,
  onSuccess,
  onCancel,
}: {
  defaultEmployeeId?: string;
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const queryClient = useQueryClient();
  const { data: lookups } = useLookups();
  const [error, setError] = React.useState<string | null>(null);
  const today = todayDateOnly();
  const [form, setForm] = React.useState({
    employeeId: defaultEmployeeId ?? "",
    startDate: today,
    endDate: addDaysOnly(today, 1),
    type: "leave",
    status: "approved",
    reason: "",
  });

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((previous) => ({ ...previous, [key]: value }));
  }

  const mutation = useMutation({
    mutationFn: () =>
      apiFetch("/api/availability", {
        method: "POST",
        body: { ...form, reason: form.reason || null },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["availability"] });
      queryClient.invalidateQueries({ queryKey: ["calendar"] });
      queryClient.invalidateQueries({ queryKey: queryKeys.employee(form.employeeId) });
      onSuccess();
    },
    onError: (caught) =>
      setError(caught instanceof ApiError ? caught.message : "Unable to record this availability block."),
  });

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        mutation.mutate();
      }}
      className="flex flex-col gap-4"
    >
      <FormError message={error} />
      <FormGrid>
        <Field label="Crew member" required className="sm:col-span-2">
          <Select value={form.employeeId} onChange={(event) => set("employeeId", event.target.value)} disabled={!!defaultEmployeeId}>
            <option value="">Select a person</option>
            {lookups?.employees.map((employee) => (
              <option key={employee.id} value={employee.id}>
                {employee.name} — {employee.designationName}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="From" required>
          <Input type="date" value={form.startDate} onChange={(event) => set("startDate", event.target.value)} />
        </Field>
        <Field label="To" required>
          <Input type="date" value={form.endDate} onChange={(event) => set("endDate", event.target.value)} />
        </Field>
        <Field label="Type">
          <Select value={form.type} onChange={(event) => set("type", event.target.value)}>
            {Object.entries(AVAILABILITY_TYPE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Approval">
          <Select value={form.status} onChange={(event) => set("status", event.target.value)}>
            <option value="approved">Approved</option>
            <option value="pending">Pending</option>
            <option value="declined">Declined</option>
          </Select>
        </Field>
      </FormGrid>
      <Field label="Reason">
        <Textarea value={form.reason} onChange={(event) => set("reason", event.target.value)} rows={3} />
      </Field>
      <FormActions onCancel={onCancel} pending={mutation.isPending} submitLabel="Record unavailability" />
    </form>
  );
}
