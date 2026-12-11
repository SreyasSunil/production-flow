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
  });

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
        <Field label="Link team profile" hint="Optional. Links this login to a team member.">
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
