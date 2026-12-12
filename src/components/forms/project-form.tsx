"use client";

import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { ColorField, FormError, FormGrid, FormActions, SectionLabel } from "@/components/forms/form-utils";
import { apiFetch, ApiError, queryKeys } from "@/lib/client";
import { useLookups } from "@/lib/queries";
import {
  PRIORITIES,
  PRIORITY_META,
  PROJECT_STATUSES,
  PROJECT_STATUS_META,
  PROJECT_TYPES,
  PROJECT_TYPE_LABELS,
  type Priority,
  type ProjectStatus,
  type ProjectType,
} from "@/lib/constants";
import type { ProjectDetail } from "@/lib/types";
import { CountrySelect } from "@/components/forms/country-select";
import { countryName } from "@/lib/countries";
import { todayDateOnly, addDaysOnly } from "@/lib/dates";

type StaffingRow = { designationId: string; requiredCount: number };

export function ProjectForm({
  project,
  onSuccess,
  onCancel,
}: {
  project?: ProjectDetail;
  onSuccess: (id?: string) => void;
  onCancel: () => void;
}) {
  const queryClient = useQueryClient();
  const { data: lookups } = useLookups();
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const [error, setError] = React.useState<string | null>(null);
  const [staffing, setStaffing] = React.useState<StaffingRow[]>(
    project?.staffingRequirements.map((row) => ({
      designationId: row.designationId,
      requiredCount: row.requiredCount,
    })) ?? [],
  );

  const today = todayDateOnly();
  const [form, setForm] = React.useState({
    name: project?.name ?? "",
    projectCode: project?.projectCode ?? "",
    clientId: project?.client?.id ?? "",
    venueId: project?.venue?.id ?? "",
    projectType: project?.projectType ?? "corporate",
    status: project?.status ?? "tentative",
    priority: project?.priority ?? "medium",
    description: project?.description ?? "",
    notes: project?.notes ?? "",
    startDate: project?.startDate ?? today,
    endDate: project?.endDate ?? addDaysOnly(today, 6),
    loadInDate: project?.loadInDate ?? "",
    setupDate: project?.setupDate ?? "",
    rehearsalDate: project?.rehearsalDate ?? "",
    showDate: project?.showDate ?? "",
    strikeDate: project?.strikeDate ?? "",
    loadOutDate: project?.loadOutDate ?? "",
    timezone: project?.timezone ?? "Asia/Dubai",
    color: project?.color ?? "#4f46e5",
    boardCode: project?.boardCode ?? "",
    country: project?.country ?? "",
  });

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((previous) => ({ ...previous, [key]: value }));
  }

  const mutation = useMutation({
    mutationFn: async () => {
      const payload = {
        ...form,
        clientId: form.clientId || null,
        venueId: form.venueId || null,
        boardCode: form.boardCode.trim() || null,
        country: form.country || null,
        loadInDate: form.loadInDate || null,
        setupDate: form.setupDate || null,
        rehearsalDate: form.rehearsalDate || null,
        showDate: form.showDate || null,
        strikeDate: form.strikeDate || null,
        loadOutDate: form.loadOutDate || null,
        staffingRequirements: staffing
          .filter((row) => row.designationId)
          .map((row) => ({ designationId: row.designationId, requiredCount: row.requiredCount, notes: null })),
      };
      if (project) {
        return apiFetch<{ id?: string }>(`/api/projects/${project.id}`, { method: "PATCH", body: payload });
      }
      return apiFetch<{ id: string }>("/api/projects", { method: "POST", body: payload });
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      queryClient.invalidateQueries({ queryKey: queryKeys.project(project?.id ?? "") });
      queryClient.invalidateQueries({ queryKey: queryKeys.lookups });
      onSuccess(result?.id ?? project?.id);
    },
    onError: (caught) => {
      if (caught instanceof ApiError) {
        setError(caught.message);
        if (caught.details) {
          setFieldErrors(
            Object.fromEntries(caught.details.filter((detail) => detail.path).map((detail) => [detail.path!, detail.message])),
          );
        }
      } else {
        setError("Unable to save the project.");
      }
    },
  });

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
        <Field label="Project name" required error={fieldErrors.name} className="sm:col-span-2">
          <Input
            value={form.name}
            onChange={(event) => set("name", event.target.value)}
            placeholder="e.g. Aurora Summit — Main Stage"
            autoFocus
          />
        </Field>
        <Field label="Project code" hint="Leave blank to auto-generate." error={fieldErrors.projectCode}>
          <Input
            value={form.projectCode}
            onChange={(event) => set("projectCode", event.target.value.toUpperCase())}
            placeholder="PF-2026-014"
          />
        </Field>
        <Field label="Client">
          <Select value={form.clientId} onChange={(event) => set("clientId", event.target.value)}>
            <option value="">No client</option>
            {lookups?.clients.map((client) => (
              <option key={client.id} value={client.id}>
                {client.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Venue">
          <Select
            value={form.venueId}
            onChange={(event) => {
              set("venueId", event.target.value);
              // Picking a venue fills in the country, unless one was already chosen.
              const venue = lookups?.venues.find((item) => item.id === event.target.value);
              if (venue?.country && !form.country) set("country", countryName(venue.country) ?? "");
            }}
          >
            <option value="">No venue</option>
            {lookups?.venues.map((venue) => (
              <option key={venue.id} value={venue.id}>
                {venue.name}
                {venue.city ? ` — ${venue.city}` : ""}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="Country"
          error={fieldErrors.country}
          hint="Crew from a branch in another country get a trip and their visa days are counted."
        >
          <CountrySelect value={form.country} onChange={(value) => set("country", value)} placeholder="Same as the venue / not set" />
        </Field>
        <Field
          label="Board code"
          error={fieldErrors.boardCode}
          hint={`Short name on the status board, e.g. GITEX. Empty uses ${form.projectCode || "the project code"}.`}
        >
          <Input value={form.boardCode} maxLength={16} onChange={(event) => set("boardCode", event.target.value.toUpperCase())} placeholder="GITEX" />
        </Field>
        <Field label="Project type">
          <Select value={form.projectType} onChange={(event) => set("projectType", event.target.value as ProjectType)}>
            {PROJECT_TYPES.map((type) => (
              <option key={type} value={type}>
                {PROJECT_TYPE_LABELS[type]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Status">
          <Select value={form.status} onChange={(event) => set("status", event.target.value as ProjectStatus)}>
            {PROJECT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {PROJECT_STATUS_META[status].label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Priority">
          <Select value={form.priority} onChange={(event) => set("priority", event.target.value as Priority)}>
            {PRIORITIES.map((priority) => (
              <option key={priority} value={priority}>
                {PRIORITY_META[priority].label}
              </option>
            ))}
          </Select>
        </Field>
      </FormGrid>

      <SectionLabel>Timeline</SectionLabel>
      <FormGrid columns={3}>
        <Field label="Start date" required error={fieldErrors.startDate}>
          <Input type="date" value={form.startDate} onChange={(event) => set("startDate", event.target.value)} />
        </Field>
        <Field label="End date" required error={fieldErrors.endDate}>
          <Input type="date" value={form.endDate} onChange={(event) => set("endDate", event.target.value)} />
        </Field>
        <Field label="Timezone">
          <Input value={form.timezone} onChange={(event) => set("timezone", event.target.value)} />
        </Field>
        <Field label="Load-in">
          <Input type="date" value={form.loadInDate} onChange={(event) => set("loadInDate", event.target.value)} />
        </Field>
        <Field label="Setup">
          <Input type="date" value={form.setupDate} onChange={(event) => set("setupDate", event.target.value)} />
        </Field>
        <Field label="Rehearsal">
          <Input
            type="date"
            value={form.rehearsalDate}
            onChange={(event) => set("rehearsalDate", event.target.value)}
          />
        </Field>
        <Field label="Show date">
          <Input type="date" value={form.showDate} onChange={(event) => set("showDate", event.target.value)} />
        </Field>
        <Field label="Strike">
          <Input type="date" value={form.strikeDate} onChange={(event) => set("strikeDate", event.target.value)} />
        </Field>
        <Field label="Load-out">
          <Input type="date" value={form.loadOutDate} onChange={(event) => set("loadOutDate", event.target.value)} />
        </Field>
      </FormGrid>

      <FormGrid>
        <Field label="Description">
          <Textarea
            value={form.description}
            onChange={(event) => set("description", event.target.value)}
            placeholder="Scope, staging notes, client expectations…"
            rows={3}
          />
        </Field>
        <Field label="Internal notes">
          <Textarea
            value={form.notes}
            onChange={(event) => set("notes", event.target.value)}
            placeholder="Call times, contacts, risk notes…"
            rows={3}
          />
        </Field>
      </FormGrid>

      <div className="flex items-end justify-between gap-4">
        <ColorField value={form.color} onChange={(value) => set("color", value)} />
      </div>

      <SectionLabel>Staffing requirements</SectionLabel>
      <div className="flex flex-col gap-2">
        {staffing.length === 0 ? (
          <p className="text-[11px] text-slate-500">
            Add the designations this project needs. Open positions are calculated against actual
            assignments.
          </p>
        ) : null}
        {staffing.map((row, index) => (
          <div key={index} className="flex items-center gap-2">
            <Select
              value={row.designationId}
              onChange={(event) =>
                setStaffing((rows) =>
                  rows.map((item, itemIndex) =>
                    itemIndex === index ? { ...item, designationId: event.target.value } : item,
                  ),
                )
              }
              className="flex-1"
            >
              <option value="">Select designation</option>
              {lookups?.designations.map((designation) => (
                <option key={designation.id} value={designation.id}>
                  {designation.name}
                </option>
              ))}
            </Select>
            <Input
              type="number"
              min={0}
              max={200}
              value={row.requiredCount}
              onChange={(event) =>
                setStaffing((rows) =>
                  rows.map((item, itemIndex) =>
                    itemIndex === index
                      ? { ...item, requiredCount: Math.max(0, Number(event.target.value) || 0) }
                      : item,
                  ),
                )
              }
              className="w-24"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => setStaffing((rows) => rows.filter((_, itemIndex) => itemIndex !== index))}
            >
              <Trash2 className="h-3.5 w-3.5 text-slate-400" />
            </Button>
          </div>
        ))}
        <div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setStaffing((rows) => [...rows, { designationId: "", requiredCount: 1 }])}
          >
            <Plus className="h-3.5 w-3.5" /> Add designation
          </Button>
        </div>
      </div>

      <FormActions onCancel={onCancel} pending={mutation.isPending} submitLabel={project ? "Save changes" : "Create project"} />
    </form>
  );
}
