"use client";

import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { FormActions, FormError, FormGrid } from "@/components/forms/form-utils";
import { apiFetch, ApiError } from "@/lib/client";
import { MILESTONE_PHASE_META } from "@/lib/constants";
import type { Milestone } from "@/lib/types";
import { todayDateOnly } from "@/lib/dates";

export function MilestoneForm({
  projectId,
  milestone,
  onSuccess,
  onCancel,
}: {
  projectId: string;
  milestone?: Milestone;
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const queryClient = useQueryClient();
  const [error, setError] = React.useState<string | null>(null);
  const [form, setForm] = React.useState({
    title: milestone?.title ?? "",
    description: milestone?.description ?? "",
    phase: milestone?.phase ?? "custom",
    status: milestone?.status ?? "pending",
    startAt: milestone?.startAt.slice(0, 10) ?? todayDateOnly(),
    endAt: milestone?.endAt?.slice(0, 10) ?? "",
  });

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((previous) => ({ ...previous, [key]: value }));
  }

  const mutation = useMutation({
    mutationFn: () => {
      const payload = {
        ...form,
        description: form.description || null,
        endAt: form.endAt || null,
        allDay: true,
      };
      if (milestone) {
        return apiFetch(`/api/milestones/${milestone.id}`, { method: "PATCH", body: payload });
      }
      return apiFetch(`/api/projects/${projectId}/milestones`, { method: "POST", body: payload });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      onSuccess();
    },
    onError: (caught) => setError(caught instanceof ApiError ? caught.message : "Unable to save milestone."),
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
      <Field label="Milestone" required>
        <Input value={form.title} onChange={(event) => set("title", event.target.value)} autoFocus placeholder="e.g. Main stage load-in" />
      </Field>
      <FormGrid>
        <Field label="Phase">
          <Select value={form.phase} onChange={(event) => set("phase", event.target.value)}>
            {Object.entries(MILESTONE_PHASE_META).map(([value, meta]) => (
              <option key={value} value={value}>
                {meta.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Status">
          <Select value={form.status} onChange={(event) => set("status", event.target.value)}>
            <option value="pending">Pending</option>
            <option value="in_progress">In progress</option>
            <option value="completed">Completed</option>
            <option value="at_risk">At risk</option>
            <option value="cancelled">Cancelled</option>
          </Select>
        </Field>
        <Field label="Start" required>
          <Input type="date" value={form.startAt} onChange={(event) => set("startAt", event.target.value)} />
        </Field>
        <Field label="End">
          <Input type="date" value={form.endAt} onChange={(event) => set("endAt", event.target.value)} />
        </Field>
      </FormGrid>
      <Field label="Description">
        <Textarea value={form.description} onChange={(event) => set("description", event.target.value)} rows={3} />
      </Field>
      <FormActions onCancel={onCancel} pending={mutation.isPending} submitLabel={milestone ? "Save milestone" : "Add milestone"} />
    </form>
  );
}
