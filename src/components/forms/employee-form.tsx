"use client";

import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Checkbox } from "@/components/ui/controls";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { ColorField, FormActions, FormError, FormGrid, SectionLabel } from "@/components/forms/form-utils";
import { apiFetch, ApiError, queryKeys } from "@/lib/client";
import { useLookups } from "@/lib/queries";
import { CREW_TYPE_LABELS, CREW_TYPES, EMPLOYEE_STATUS_META, EMPLOYMENT_TYPE_LABELS, type EmployeeStatus } from "@/lib/constants";
import type { EmployeeDetail } from "@/lib/types";

const STATUSES = Object.keys(EMPLOYEE_STATUS_META) as Array<keyof typeof EMPLOYEE_STATUS_META>;
const EMPLOYMENT_TYPES = Object.keys(EMPLOYMENT_TYPE_LABELS);

export function EmployeeForm({
  employee,
  onSuccess,
  onCancel,
}: {
  employee?: EmployeeDetail;
  onSuccess: (id?: string) => void;
  onCancel: () => void;
}) {
  const queryClient = useQueryClient();
  const { data: lookups } = useLookups();
  const [error, setError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const [skillIds, setSkillIds] = React.useState<string[]>([]);

  React.useEffect(() => {
    if (!employee || !lookups) return;
    setSkillIds(
      lookups.skills
        .filter((skill) => employee.skills.includes(skill.name))
        .map((skill) => skill.id),
    );
  }, [employee, lookups]);

  const [form, setForm] = React.useState({
    firstName: employee?.firstName ?? "",
    lastName: employee?.lastName ?? "",
    email: employee?.email ?? "",
    phone: employee?.phone ?? "",
    designationId: employee?.designationId ?? "",
    departmentId: employee?.departmentId ?? "",
    branchId: employee?.branchId ?? "",
    crewType: employee?.crewType ?? "staff",
    status: employee?.status ?? "active",
    employmentType: employee?.employmentType ?? "full_time",
    weeklyCapacityHours: employee?.weeklyCapacityHours ?? 40,
    location: employee?.location ?? "",
    timezone: employee?.timezone ?? "Asia/Dubai",
    hireDate: employee?.hireDate ?? "",
    avatarColor: employee?.avatarColor ?? "#6366f1",
    notes: employee?.notes ?? "",
    nationality: employee?.nationality ?? "",
    dateOfBirth: employee?.dateOfBirth ?? "",
    emergencyContactName: employee?.emergencyContactName ?? "",
    emergencyContactPhone: employee?.emergencyContactPhone ?? "",
    employeeCode: employee?.employeeCode ?? "",
  });

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((previous) => ({ ...previous, [key]: value }));
  }

  // Only offer departments and branches this login looks after (the server enforces the same rule).
  const scope = lookups?.crewScope;
  const departmentOptions = (lookups?.departments ?? []).filter(
    (department) => !scope?.departmentIds || scope.departmentIds.includes(department.id) || department.id === employee?.departmentId,
  );
  const branchOptions = (lookups?.branches ?? []).filter(
    (branch) =>
      (branch.isActive || branch.id === employee?.branchId) &&
      (!scope?.branchIds || scope.branchIds.includes(branch.id) || branch.id === employee?.branchId),
  );
  // Titles for the chosen department, plus titles shared by every department. Sorted by level.
  const designationOptions = (lookups?.designations ?? []).filter(
    (designation) =>
      !designation.departmentId || designation.departmentId === form.departmentId || designation.id === form.designationId,
  );

  // A single option is picked for the user, so a one-branch company never has to think about branches.
  React.useEffect(() => {
    if (!employee && !form.branchId && branchOptions.length === 1) set("branchId", branchOptions[0].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branchOptions.length]);

  const mutation = useMutation<{ id?: string }>({
    mutationFn: () => {
      const payload = {
        ...form,
        phone: form.phone || null,
        location: form.location || null,
        hireDate: form.hireDate || null,
        notes: form.notes || null,
        nationality: form.nationality || null,
        dateOfBirth: form.dateOfBirth || null,
        emergencyContactName: form.emergencyContactName || null,
        emergencyContactPhone: form.emergencyContactPhone || null,
        skillIds,
        ...(employee ? { employeeCode: form.employeeCode } : {}),
      };
      if (employee) {
        return apiFetch<{ id?: string }>(`/api/employees/${employee.id}`, { method: "PATCH", body: payload });
      }
      return apiFetch<{ id?: string }>("/api/employees", { method: "POST", body: payload });
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["employees"] });
      queryClient.invalidateQueries({ queryKey: queryKeys.lookups });
      queryClient.invalidateQueries({ queryKey: queryKeys.employee(employee?.id ?? "") });
      onSuccess((result as { id?: string })?.id ?? employee?.id);
    },
    onError: (caught) => {
      if (caught instanceof ApiError) {
        setError(caught.message);
        if (caught.details) {
          setFieldErrors(
            Object.fromEntries(caught.details.filter((detail) => detail.path).map((detail) => [detail.path!, detail.message])),
          );
        }
      } else setError("Unable to save this crew member.");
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
        <Field label="First name" required error={fieldErrors.firstName}>
          <Input value={form.firstName} onChange={(event) => set("firstName", event.target.value)} autoFocus />
        </Field>
        <Field label="Last name" required error={fieldErrors.lastName}>
          <Input value={form.lastName} onChange={(event) => set("lastName", event.target.value)} />
        </Field>
        <Field label="Email" required error={fieldErrors.email}>
          <Input type="email" value={form.email} onChange={(event) => set("email", event.target.value)} />
        </Field>
        <Field label="Phone">
          <Input value={form.phone} onChange={(event) => set("phone", event.target.value)} placeholder="+971 …" />
        </Field>
        {employee ? (
          <Field label="Team code" hint="Unique identifier used across schedules.">
            <Input value={form.employeeCode} onChange={(event) => set("employeeCode", event.target.value)} />
          </Field>
        ) : null}
        <Field label="Department" required error={fieldErrors.departmentId}>
          <Select
            value={form.departmentId}
            onChange={(event) => {
              const departmentId = event.target.value;
              const current = lookups?.designations.find((designation) => designation.id === form.designationId);
              setForm((previous) => ({
                ...previous,
                departmentId,
                // A title that belongs to another department no longer fits; shared titles stay.
                designationId: current && current.departmentId && current.departmentId !== departmentId ? "" : previous.designationId,
              }));
            }}
          >
            <option value="">Select department</option>
            {departmentOptions.map((department) => (
              <option key={department.id} value={department.id}>
                {department.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="Job title"
          required
          error={fieldErrors.designationId}
          hint={form.departmentId ? undefined : "Choose the department first to see its titles."}
        >
          <Select value={form.designationId} onChange={(event) => set("designationId", event.target.value)}>
            <option value="">Select job title</option>
            {designationOptions.map((designation) => (
              <option key={designation.id} value={designation.id}>
                {designation.name}
                {designation.levelName ? ` · ${designation.levelName}` : ""}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="Branch"
          required
          error={fieldErrors.branchId}
          hint={branchOptions.length === 0 ? "No branches yet. An admin adds them in Administration → Crew setup." : undefined}
        >
          <Select value={form.branchId} onChange={(event) => set("branchId", event.target.value)}>
            <option value="">Select branch</option>
            {branchOptions.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Crew type" hint="Staff, freelancer or on a mission visa.">
          <Select value={form.crewType} onChange={(event) => set("crewType", event.target.value as typeof form.crewType)}>
            {CREW_TYPES.map((type) => (
              <option key={type} value={type}>
                {CREW_TYPE_LABELS[type]}
              </option>
            ))}
          </Select>
        </Field>
      </FormGrid>

      <SectionLabel>Personal details</SectionLabel>
      <FormGrid>
        <Field label="Nationality">
          <Input value={form.nationality} onChange={(event) => set("nationality", event.target.value)} />
        </Field>
        <Field label="Date of birth" error={fieldErrors.dateOfBirth}>
          <Input type="date" value={form.dateOfBirth} onChange={(event) => set("dateOfBirth", event.target.value)} />
        </Field>
        <Field label="Emergency contact name">
          <Input
            value={form.emergencyContactName}
            onChange={(event) => set("emergencyContactName", event.target.value)}
          />
        </Field>
        <Field label="Emergency contact phone">
          <Input
            value={form.emergencyContactPhone}
            onChange={(event) => set("emergencyContactPhone", event.target.value)}
            placeholder="+971 …"
          />
        </Field>
      </FormGrid>
      <p className="-mt-1 text-[11px] text-slate-500">
        After saving, add visas on the profile&apos;s Visas tab, and ID, passport and licences on the Documents tab.
      </p>

      <SectionLabel>Employment</SectionLabel>
      <FormGrid columns={3}>
        <Field label="Status">
          <Select value={form.status} onChange={(event) => set("status", event.target.value as EmployeeStatus)}>
            {STATUSES.map((status) => (
              <option key={status} value={status}>
                {EMPLOYEE_STATUS_META[status].label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Employment type">
          <Select value={form.employmentType} onChange={(event) => set("employmentType", event.target.value)}>
            {EMPLOYMENT_TYPES.map((type) => (
              <option key={type} value={type}>
                {EMPLOYMENT_TYPE_LABELS[type]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Weekly capacity (hours)">
          <Input
            type="number"
            min={0}
            max={168}
            value={form.weeklyCapacityHours}
            onChange={(event) => set("weeklyCapacityHours", Number(event.target.value) || 0)}
          />
        </Field>
        <Field label="Location">
          <Input value={form.location} onChange={(event) => set("location", event.target.value)} placeholder="Dubai, UAE" />
        </Field>
        <Field label="Timezone">
          <Input value={form.timezone} onChange={(event) => set("timezone", event.target.value)} />
        </Field>
        <Field label="Hire date">
          <Input type="date" value={form.hireDate} onChange={(event) => set("hireDate", event.target.value)} />
        </Field>
      </FormGrid>

      <SectionLabel>Skills</SectionLabel>
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
        {lookups?.skills.map((skill) => {
          const checked = skillIds.includes(skill.id);
          return (
            <label
              key={skill.id}
              className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
            >
              <Checkbox
                checked={checked}
                onCheckedChange={(value) =>
                  setSkillIds((current) =>
                    value ? [...current, skill.id] : current.filter((id) => id !== skill.id),
                  )
                }
              />
              <span className="truncate">{skill.name}</span>
            </label>
          );
        })}
      </div>

      <FormGrid>
        <Field label="Remarks">
          <Textarea value={form.notes} onChange={(event) => set("notes", event.target.value)} rows={3} />
        </Field>
        <div className="flex flex-col justify-end">
          <ColorField value={form.avatarColor} onChange={(value) => set("avatarColor", value)} label="Avatar colour" />
        </div>
      </FormGrid>

      <FormActions onCancel={onCancel} pending={mutation.isPending} submitLabel={employee ? "Save changes" : "Add crew member"} />
    </form>
  );
}
