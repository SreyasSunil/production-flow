"use client";

import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Checkbox, Switch } from "@/components/ui/controls";
import { Field, Input, Select } from "@/components/ui/input";
import { FormActions, FormError, FormGrid } from "@/components/forms/form-utils";
import { apiFetch, ApiError, queryKeys } from "@/lib/client";
import { useLookups } from "@/lib/queries";
import type { AdminPayload } from "@/lib/types";
import { generateTemporaryPassword, PasswordRules } from "@/components/auth/password-field";

type AdminUser = AdminPayload["users"][number];

export function UserForm({
  user,
  onSuccess,
  onCancel,
}: {
  user?: AdminUser;
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const queryClient = useQueryClient();
  const { data: lookups } = useLookups();
  const [error, setError] = React.useState<string | null>(null);
  const [form, setForm] = React.useState({
    name: user?.name ?? "",
    email: user?.email ?? "",
    password: "",
    roleId: user?.roleId ?? "",
    employeeId: user?.employeeId ?? "",
    isActive: user?.isActive ?? true,
    requireChange: true,
    // null = every department / branch, now and in future.
    departmentIds: (user?.departmentIds ?? null) as string[] | null,
    branchIds: (user?.branchIds ?? null) as string[] | null,
  });
  const isSuperAdmin = lookups?.roles.find((role) => role.id === form.roleId)?.key === "super_admin";

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((previous) => ({ ...previous, [key]: value }));
  }

  const mutation = useMutation({
    mutationFn: () => {
      if (user) {
        return apiFetch(`/api/admin/users/${user.id}`, {
          method: "PATCH",
          body: {
            name: form.name,
            roleId: form.roleId,
            employeeId: form.employeeId || null,
            isActive: form.isActive,
            ...(isSuperAdmin ? {} : { departmentIds: form.departmentIds, branchIds: form.branchIds }),
          },
        });
      }
      return apiFetch("/api/admin/users", {
        method: "POST",
        body: {
          name: form.name,
          email: form.email,
          password: form.password,
          roleId: form.roleId,
          employeeId: form.employeeId || null,
          isActive: form.isActive,
          requireChange: form.requireChange,
          departmentIds: isSuperAdmin ? null : form.departmentIds,
          branchIds: isSuperAdmin ? null : form.branchIds,
        },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.admin });
      onSuccess();
    },
    onError: (caught) => setError(caught instanceof ApiError ? caught.message : "Unable to save this user."),
  });

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        if (!isSuperAdmin && (form.departmentIds?.length === 0 || form.branchIds?.length === 0)) {
          setError("Pick at least one department and one branch, or choose All.");
          return;
        }
        mutation.mutate();
      }}
      className="flex flex-col gap-4"
    >
      <FormError message={error} />
      <FormGrid>
        <Field label="Full name" required>
          <Input value={form.name} onChange={(event) => set("name", event.target.value)} autoFocus />
        </Field>
        <Field label="Email" required>
          <Input
            type="email"
            value={form.email}
            onChange={(event) => set("email", event.target.value)}
            disabled={!!user}
          />
        </Field>
        {!user ? (
          <Field label="First password" required hint={<PasswordRules value={form.password} />}>
            <div className="flex gap-1.5">
              <Input
                type="text"
                value={form.password}
                onChange={(event) => set("password", event.target.value)}
                autoComplete="off"
                spellCheck={false}
                className="font-mono"
              />
              <button
                type="button"
                onClick={() => set("password", generateTemporaryPassword())}
                className="shrink-0 rounded-lg border border-slate-200 px-2.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
              >
                Generate
              </button>
            </div>
          </Field>
        ) : null}
        <Field label="Role" required>
          <Select value={form.roleId} onChange={(event) => set("roleId", event.target.value)}>
            <option value="">Select role</option>
            {lookups?.roles.map((role) => (
              <option key={role.id} value={role.id}>
                {role.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Link crew profile" hint="Optional. Links this login to a crew member.">
          <Select value={form.employeeId} onChange={(event) => set("employeeId", event.target.value)}>
            <option value="">No linked profile</option>
            {lookups?.employees.map((employee) => (
              <option key={employee.id} value={employee.id}>
                {employee.name} — {employee.designationName}
              </option>
            ))}
          </Select>
        </Field>
        <div className="flex items-end">
          <label className="flex h-9 w-full cursor-pointer items-center justify-between rounded-lg border border-slate-200 px-3 text-xs text-slate-700">
            Account active
            <Switch checked={form.isActive} onCheckedChange={(value) => set("isActive", value)} />
          </label>
        </div>
      </FormGrid>
      {isSuperAdmin ? (
        <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[12px] text-slate-600">
          Super admins always see every department and branch.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          <ScopePicker
            label="Departments they look after"
            options={lookups?.departments ?? []}
            value={form.departmentIds}
            onChange={(value) => set("departmentIds", value)}
          />
          <ScopePicker
            label="Branches they look after"
            options={lookups?.branches ?? []}
            value={form.branchIds}
            onChange={(value) => set("branchIds", value)}
          />
          <p className="-mt-1 text-[11px] text-slate-500">
            They only see, schedule and edit crew in these departments and branches.
          </p>
        </div>
      )}
      {!user ? (
        <label className="flex cursor-pointer items-start gap-2 text-[12px] text-slate-600">
          <Checkbox
            checked={form.requireChange}
            onCheckedChange={(value) => set("requireChange", value === true)}
            className="mt-0.5"
          />
          <span>
            Ask them to choose their own password the first time they sign in
            <span className="block text-[11px] text-slate-400">Recommended: then only they know it.</span>
          </span>
        </label>
      ) : null}
      <FormActions onCancel={onCancel} pending={mutation.isPending} submitLabel={user ? "Save user" : "Create user"} />
    </form>
  );
}

/** "All" (null, which also covers ones added later) or a hand-picked list. */
function ScopePicker({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Array<{ id: string; name: string }>;
  value: string[] | null;
  onChange: (value: string[] | null) => void;
}) {
  const all = value === null;
  return (
    <fieldset className="rounded-lg border border-slate-200 px-3 py-2">
      <legend className="px-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</legend>
      <label className="flex cursor-pointer items-center gap-2 text-[12px] text-slate-700">
        <Checkbox checked={all} onCheckedChange={(checked) => onChange(checked === true ? null : [])} />
        All, including any added later
      </label>
      {!all ? (
        options.length ? (
          <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {options.map((option) => (
              <label key={option.id} className="flex cursor-pointer items-center gap-2 text-[12px] text-slate-700">
                <Checkbox
                  checked={value.includes(option.id)}
                  onCheckedChange={(checked) =>
                    onChange(checked === true ? [...value, option.id] : value.filter((id) => id !== option.id))
                  }
                />
                <span className="truncate">{option.name}</span>
              </label>
            ))}
          </div>
        ) : (
          <p className="mt-1 text-[11px] text-slate-500">Nothing to choose yet. Add them first.</p>
        )
      ) : null}
    </fieldset>
  );
}
