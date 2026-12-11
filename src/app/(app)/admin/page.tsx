"use client";

import { FormCardSkeleton, ListSkeleton, SkeletonRegion, TableSkeleton } from "@/components/skeletons";
import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ChevronLeft,
  ChevronRight,
  KeyRound,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserCog,
  Users,
  Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Field, Select } from "@/components/ui/input";
import { Avatar, Checkbox, Switch, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/controls";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  EmptyState,
  PageHeader,
  Spinner,
  TableShell,
  Td,
  Th,
  Tr,
} from "@/components/ui/layout-bits";
import { UserForm } from "@/components/forms/user-form";
import { ResetPasswordDialog } from "@/components/forms/reset-password-dialog";
import { CrewSetupTab } from "@/components/admin/crew-setup-tab";
import { ColorField } from "@/components/forms/form-utils";
import { ConfirmDialog } from "@/components/dialogs/confirm-dialog";
import { useAdmin, useAuditLogs } from "@/lib/queries";
import { apiFetch, ApiError, queryKeys } from "@/lib/client";
import { useSession } from "@/components/shell/session";
import { can } from "@/components/shell/nav-config";
import { formatDateTime } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { AdminPayload } from "@/lib/types";

type AdminUser = AdminPayload["users"][number];
type AdminRole = AdminPayload["roles"][number];
type Department = AdminPayload["departments"][number];
type Designation = AdminPayload["designations"][number];
type Skill = AdminPayload["skills"][number];
type PermissionCatalog = AdminPayload["permissionCatalog"];

export default function AdminPage() {
  const user = useSession();
  const [tab, setTab] = React.useState("users");
  const manageable = can(user, "admin.users") || can(user, "admin.roles") || can(user, "admin.taxonomy");
  const { data, isLoading, isError, refetch } = useAdmin({ enabled: manageable });

  if (!manageable) {
    return (
      <Card className="p-6">
        <EmptyState
          icon={<ShieldCheck />}
          title="Administrator access required"
          description="Your role does not include administration permissions."
        />
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Workspace"
        title="Administration"
        description="Users, role permissions, reference data and the immutable audit log."
      />

      {isLoading || !data ? (
        <SkeletonRegion label="Loading administration" className="flex flex-col gap-3">
          <FormCardSkeleton fields={2} />
          <TableSkeleton rows={5} />
        </SkeletonRegion>
      ) : isError ? (
        <Card className="p-6 text-sm text-rose-600">
          Failed to load administration data.{" "}
          <button className="font-medium underline" onClick={() => refetch()}>
            Retry
          </button>
        </Card>
      ) : (
        <Tabs value={tab} onValueChange={setTab} className="flex flex-col gap-3">
          <TabsList className="w-fit">
            <TabsTrigger value="users">Users</TabsTrigger>
            <TabsTrigger value="roles">Roles &amp; permissions</TabsTrigger>
            <TabsTrigger value="crew-setup">Crew setup</TabsTrigger>
            <TabsTrigger value="taxonomy">Departments &amp; titles</TabsTrigger>
            <TabsTrigger value="audit">Audit log</TabsTrigger>
          </TabsList>

          <TabsContent value="users">
            <UsersTab data={data} />
          </TabsContent>
          <TabsContent value="roles">
            <RolesTab roles={data.roles} catalog={data.permissionCatalog} />
          </TabsContent>
          <TabsContent value="crew-setup">
            <CrewSetupTab data={data} editable={can(user, "admin.taxonomy")} />
          </TabsContent>
          <TabsContent value="taxonomy">
            <TaxonomyTab data={data} />
          </TabsContent>
          <TabsContent value="audit">
            <AuditTab actorOptions={data.users} />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}

/** "All departments", "Lighting" or "3 departments", short enough for a table cell. */
function scopeSummary(ids: string[] | null, options: Array<{ id: string; name: string }>, noun: string) {
  if (ids === null) return `All ${noun}`;
  if (ids.length === 1) return options.find((option) => option.id === ids[0])?.name ?? `1 ${noun.slice(0, -1)}`;
  return ids.length ? `${ids.length} ${noun}` : `No ${noun}`;
}

function UsersTab({ data }: { data: AdminPayload }) {
  const user = useSession();
  const queryClient = useQueryClient();
  const [search, setSearch] = React.useState("");
  const [createOpen, setCreateOpen] = React.useState(false);
  const [editTarget, setEditTarget] = React.useState<AdminUser | null>(null);
  const [resetTarget, setResetTarget] = React.useState<AdminUser | null>(null);

  const toggle = useMutation({
    mutationFn: (target: AdminUser) =>
      apiFetch(`/api/admin/users/${target.id}`, {
        method: "PATCH",
        body: { isActive: !target.isActive },
      }),
    onSuccess: (_result, target) => {
      toast.success(target.isActive ? "User deactivated." : "User activated.");
      queryClient.invalidateQueries({ queryKey: queryKeys.admin });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Unable to update user."),
  });

  const items = React.useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return data.users;
    return data.users.filter(
      (row) =>
        row.name.toLowerCase().includes(term) ||
        row.email.toLowerCase().includes(term) ||
        row.roleName.toLowerCase().includes(term),
    );
  }, [data.users, search]);

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-3">
        <div>
          <CardTitle>Workspace users</CardTitle>
          <CardDescription>
            {data.users.length} account{data.users.length === 1 ? "" : "s"} ·{" "}
            {data.users.filter((row) => row.isActive).length} active
          </CardDescription>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative w-52">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search users…"
              className="h-8 pl-8 text-xs"
            />
          </div>
          {can(user, "admin.users") ? (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> Add user
            </Button>
          ) : null}
        </div>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <EmptyState compact icon={<Users />} title="No users match that search" />
        ) : (
          <TableShell>
            <table className="w-full min-w-[720px] border-collapse">
              <thead>
                <tr>
                  <Th>User</Th>
                  <Th>Role</Th>
                  <Th>Looks after</Th>
                  <Th>Crew link</Th>
                  <Th>Last login</Th>
                  <Th className="text-right">Status</Th>
                  {can(user, "admin.users") ? <Th className="w-[1%] text-right">Actions</Th> : null}
                </tr>
              </thead>
              <tbody>
                {items.map((row) => (
                  <Tr key={row.id}>
                    <Td>
                      <div className="flex items-center gap-2.5">
                        <Avatar name={row.name} color="#4f46e5" size="sm" />
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => can(user, "admin.users") && setEditTarget(row)}
                            className="block truncate text-[12px] font-medium text-slate-800 hover:text-indigo-700"
                          >
                            {row.name}
                          </button>
                          <div className="truncate text-[10px] text-slate-400">{row.email}</div>
                          {row.mustChangePassword ? (
                            <span
                              className="mt-0.5 inline-flex rounded-full bg-amber-50 px-1.5 py-px text-[9px] font-medium text-amber-700 ring-1 ring-inset ring-amber-200"
                              title="They'll choose their own password the next time they sign in."
                            >
                              Temporary password
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </Td>
                    <Td>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 ring-1 ring-inset ring-slate-200">
                        {row.roleName}
                      </span>
                    </Td>
                    <Td>
                      <span className="text-[11px] text-slate-500">
                        {scopeSummary(row.departmentIds, data.departments, "departments")} ·{" "}
                        {scopeSummary(row.branchIds, data.branches, "branches")}
                      </span>
                    </Td>
                    <Td>
                      <span className="text-[11px] text-slate-500">{row.employeeName ?? "—"}</span>
                    </Td>
                    <Td>
                      <span className="text-[11px] text-slate-500">
                        {row.lastLoginAt ? formatDateTime(row.lastLoginAt, "dd MMM yyyy, HH:mm") : "Never"}
                      </span>
                    </Td>
                    <Td className="text-right">
                      {can(user, "admin.users") ? (
                        <div className="flex items-center justify-end gap-2">
                          <span
                            className={cn(
                              "text-[10px] font-medium",
                              row.isActive ? "text-emerald-600" : "text-slate-400",
                            )}
                          >
                            {row.isActive ? "Active" : "Disabled"}
                          </span>
                          <Switch
                            checked={row.isActive}
                            disabled={row.id === user.id || toggle.isPending}
                            onCheckedChange={() => toggle.mutate(row)}
                          />
                        </div>
                      ) : (
                        <span className="text-[10px] font-medium text-slate-500">
                          {row.isActive ? "Active" : "Disabled"}
                        </span>
                      )}
                    </Td>
                    {can(user, "admin.users") ? (
                      <Td className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => setEditTarget(row)}
                            aria-label={`Edit ${row.name}`}
                            title="Edit role, crew link or status"
                          >
                            <UserCog className="h-3.5 w-3.5" />
                          </Button>
                          {row.id !== user.id ? (
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => setResetTarget(row)}
                              aria-label={`Reset password for ${row.name}`}
                              title="Reset password"
                            >
                              <KeyRound className="h-3.5 w-3.5" />
                            </Button>
                          ) : (
                            // Your own password is changed on My profile, where your current password is checked.
                            <span className="inline-block h-8 w-8" aria-hidden />
                          )}
                        </div>
                      </Td>
                    ) : null}
                  </Tr>
                ))}
              </tbody>
            </table>
          </TableShell>
        )}
      </CardContent>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>Add workspace user</DialogTitle>
            <DialogDescription>Create a login and assign a role and permissions.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <UserForm
              onCancel={() => setCreateOpen(false)}
              onSuccess={() => {
                setCreateOpen(false);
                toast.success("User created.");
                queryClient.invalidateQueries({ queryKey: queryKeys.admin });
              }}
            />
          </DialogBody>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editTarget} onOpenChange={(open) => !open && setEditTarget(null)}>
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>Edit user</DialogTitle>
            <DialogDescription>Change their role, crew link, departments and branches, or status. Use the key button to reset a password.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            {editTarget ? (
              <UserForm
                user={editTarget}
                onCancel={() => setEditTarget(null)}
                onSuccess={() => {
                  setEditTarget(null);
                  toast.success("User updated.");
                  queryClient.invalidateQueries({ queryKey: queryKeys.admin });
                }}
              />
            ) : null}
          </DialogBody>
        </DialogContent>
      </Dialog>
      <ResetPasswordDialog target={resetTarget} onClose={() => setResetTarget(null)} />
    </Card>
  );
}

function RolesTab({ roles, catalog }: { roles: AdminRole[]; catalog: PermissionCatalog }) {
  const user = useSession();
  const [selectedId, setSelectedId] = React.useState(roles[0]?.id ?? "");
  const selected = roles.find((role) => role.id === selectedId) ?? roles[0];
  const groups = React.useMemo(() => {
    const map = new Map<string, PermissionCatalog>();
    for (const permission of catalog) {
      const list = map.get(permission.group) ?? [];
      list.push(permission);
      map.set(permission.group, list);
    }
    return Array.from(map.entries());
  }, [catalog]);

  return (
    <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
      <Card className="p-2">
        <div className="px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">Roles</div>
        <div className="flex flex-col gap-0.5">
          {roles.map((role) => (
            <button
              key={role.id}
              type="button"
              onClick={() => setSelectedId(role.id)}
              className={cn(
                "flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors",
                role.id === selected?.id ? "bg-indigo-50 text-indigo-800" : "text-slate-600 hover:bg-slate-50",
              )}
            >
              <span className="min-w-0">
                <span className="block truncate text-[12px] font-medium">{role.name}</span>
                <span className="block truncate text-[10px] text-slate-400">
                  {role.userCount} user{role.userCount === 1 ? "" : "s"}
                  {role.isSystem ? " · system" : ""}
                </span>
              </span>
              <KeyRound className="h-3.5 w-3.5 shrink-0 text-slate-300" />
            </button>
          ))}
        </div>
      </Card>

      {selected ? (
        <RolePermissions key={selected.id} role={selected} groups={groups} editable={can(user, "admin.roles")} />
      ) : (
        <Card className="p-6">
          <EmptyState compact icon={<KeyRound />} title="No roles configured" />
        </Card>
      )}
    </div>
  );
}

function RolePermissions({
  role,
  groups,
  editable,
}: {
  role: AdminRole;
  groups: Array<[string, PermissionCatalog]>;
  editable: boolean;
}) {
  const queryClient = useQueryClient();
  const [checked, setChecked] = React.useState<string[]>(role.permissionKeys);

  React.useEffect(() => {
    setChecked(role.permissionKeys);
  }, [role.permissionKeys]);

  const mutation = useMutation({
    mutationFn: () =>
      apiFetch(`/api/admin/roles/${role.id}/permissions`, {
        method: "PUT",
        body: { permissionKeys: checked },
      }),
    onSuccess: () => {
      toast.success("Role permissions updated.");
      queryClient.invalidateQueries({ queryKey: queryKeys.admin });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Unable to save permissions."),
  });

  function toggle(key: string, value: boolean) {
    setChecked((current) => (value ? [...current, key] : current.filter((item) => item !== key)));
  }

  function toggleGroup(keys: string[], value: boolean) {
    setChecked((current) =>
      value ? Array.from(new Set([...current, ...keys])) : current.filter((key) => !keys.includes(key)),
    );
  }

  const dirty = checked.length !== role.permissionKeys.length || checked.some((key) => !role.permissionKeys.includes(key));

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle>{role.name}</CardTitle>
            <CardDescription>{role.description ?? "Role permissions"}</CardDescription>
          </div>
          {editable ? (
            <Button size="sm" onClick={() => mutation.mutate()} disabled={!dirty || mutation.isPending}>
              {mutation.isPending ? "Saving…" : "Save permissions"}
            </Button>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">
              <ShieldCheck className="h-3 w-3" /> Read only
            </span>
          )}
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {groups.map(([group, permissions]) => {
          const keys = permissions.map((permission) => permission.key);
          const allChecked = keys.every((key) => checked.includes(key));
          return (
            <div key={group}>
              <div className="mb-1.5 flex items-center justify-between border-b border-slate-100 pb-1">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{group}</span>
                {editable ? (
                  <button
                    type="button"
                    onClick={() => toggleGroup(keys, !allChecked)}
                    className="text-[10px] font-medium text-indigo-600 hover:text-indigo-700"
                  >
                    {allChecked ? "Clear all" : "Select all"}
                  </button>
                ) : null}
              </div>
              <div className="grid gap-1 sm:grid-cols-2">
                {permissions.map((permission) => {
                  const active = checked.includes(permission.key);
                  return (
                    <label
                      key={permission.key}
                      className={cn(
                        "flex cursor-pointer items-start gap-2 rounded-lg border px-2.5 py-1.5 text-[11px]",
                        active ? "border-indigo-100 bg-indigo-50/60" : "border-slate-100 hover:bg-slate-50",
                        !editable && "cursor-default",
                      )}
                    >
                      <Checkbox
                        checked={active}
                        disabled={!editable}
                        onCheckedChange={(value) => toggle(permission.key, !!value)}
                        className="mt-0.5"
                      />
                      <span className="min-w-0">
                        <span className="block font-medium text-slate-700">{permission.name}</span>
                        <span className="block font-mono text-[9px] text-slate-400">{permission.key}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

function TaxonomyTab({ data }: { data: AdminPayload }) {
  const user = useSession();
  const editable = can(user, "admin.taxonomy");
  const [addType, setAddType] = React.useState<"department" | "designation" | "skill" | null>(null);
  const [editDesignation, setEditDesignation] = React.useState<Designation | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<
    { kind: "department" | "designation" | "skill"; id: string; name: string } | null
  >(null);
  const queryClient = useQueryClient();

  const remove = useMutation({
    mutationFn: (target: NonNullable<typeof deleteTarget>) =>
      apiFetch(`/api/admin/${target.kind}s/${target.id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success("Removed.");
      queryClient.invalidateQueries({ queryKey: queryKeys.admin });
      queryClient.invalidateQueries({ queryKey: queryKeys.lookups });
      setDeleteTarget(null);
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Unable to remove item."),
  });

  return (
    <div className="grid gap-4 xl:grid-cols-3">
      <TaxonomyList
        title="Departments"
        description="Operational groupings for reporting."
        icon={<Users className="h-4 w-4 text-slate-400" />}
        editable={editable}
        onAdd={() => setAddType("department")}
        items={data.departments.map((row) => ({
          id: row.id,
          name: row.name,
          meta: `${row.code} · ${row.employeeCount} people`,
          color: row.color,
          onDelete: () => setDeleteTarget({ kind: "department", id: row.id, name: row.name }),
        }))}
      />
      <TaxonomyList
        title="Job titles"
        description="Each title belongs to a department (or all) and sits on a hierarchy level."
        icon={<UserCog className="h-4 w-4 text-slate-400" />}
        editable={editable}
        onAdd={() => setAddType("designation")}
        items={data.designations.map((row) => ({
          id: row.id,
          name: row.name,
          meta: `${row.departmentName ?? "All departments"} · ${row.levelName ?? "No level"} · ${row.employeeCount} crew`,
          color: row.color,
          onEdit: () => setEditDesignation(row),
          onDelete: () => setDeleteTarget({ kind: "designation", id: row.id, name: row.name }),
        }))}
      />
      <TaxonomyList
        title="Skills"
        description="Capabilities used when matching people."
        icon={<Wrench className="h-4 w-4 text-slate-400" />}
        editable={editable}
        onAdd={() => setAddType("skill")}
        items={data.skills.map((row) => ({
          id: row.id,
          name: row.name,
          meta: `${row.category} · ${row.employeeCount} people`,
          onDelete: () => setDeleteTarget({ kind: "skill", id: row.id, name: row.name }),
        }))}
      />

      <Dialog open={!!addType} onOpenChange={(open) => !open && setAddType(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>
              Add {addType === "department" ? "department" : addType === "designation" ? "designation" : "skill"}
            </DialogTitle>
            <DialogDescription>Reference data is available immediately across scheduling.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            {addType ? (
              <TaxonomyForm
                data={data}
                type={addType}
                onCancel={() => setAddType(null)}
                onSuccess={() => {
                  setAddType(null);
                  toast.success("Added.");
                  queryClient.invalidateQueries({ queryKey: queryKeys.admin });
                  queryClient.invalidateQueries({ queryKey: queryKeys.lookups });
                }}
              />
            ) : null}
          </DialogBody>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editDesignation} onOpenChange={(open) => !open && setEditDesignation(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Edit job title</DialogTitle>
            <DialogDescription>Moving a title to another level re-sorts everyone who holds it.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            {editDesignation ? (
              <TaxonomyForm
                data={data}
                type="designation"
                designation={editDesignation}
                onCancel={() => setEditDesignation(null)}
                onSuccess={() => {
                  setEditDesignation(null);
                  toast.success("Job title updated.");
                  queryClient.invalidateQueries({ queryKey: queryKeys.admin });
                  queryClient.invalidateQueries({ queryKey: queryKeys.lookups });
                  queryClient.invalidateQueries({ queryKey: ["employees"] });
                }}
              />
            ) : null}
          </DialogBody>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={`Remove ${deleteTarget?.name ?? "item"}?`}
        description="This reference value will no longer be available for new records. Existing records keep their history."
        confirmLabel="Remove"
        destructive
        pending={remove.isPending}
        onConfirm={() => deleteTarget && remove.mutate(deleteTarget)}
      />
    </div>
  );
}

function TaxonomyList({
  title,
  description,
  icon,
  items,
  editable,
  onAdd,
}: {
  title: string;
  description: string;
  icon: React.ReactNode;
  items: Array<{ id: string; name: string; meta: string; color?: string; onEdit?: () => void; onDelete: () => void }>;
  editable: boolean;
  onAdd: () => void;
}) {
  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-2">
        <div>
          <CardTitle className="flex items-center gap-1.5">
            {icon} {title}
          </CardTitle>
          <CardDescription>{description}</CardDescription>
        </div>
        {editable ? (
          <Button variant="outline" size="icon-sm" onClick={onAdd} aria-label={`Add ${title}`}>
            <Plus className="h-3.5 w-3.5" />
          </Button>
        ) : null}
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <EmptyState compact title={`No ${title.toLowerCase()}`} />
        ) : (
          <div className="pf-scroll flex max-h-[440px] flex-col divide-y divide-slate-100 overflow-y-auto">
            {items.map((item) => (
              <div key={item.id} className="group flex items-center gap-2 py-2 first:pt-0 last:pb-0">
                {item.color ? (
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
                ) : (
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-slate-300" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12px] font-medium text-slate-800">{item.name}</div>
                  <div className="truncate text-[10px] text-slate-400">{item.meta}</div>
                </div>
                {editable && item.onEdit ? (
                  <button
                    type="button"
                    onClick={item.onEdit}
                    className="rounded p-1 text-slate-300 opacity-0 transition-opacity hover:bg-slate-100 hover:text-slate-700 focus-visible:opacity-100 group-hover:opacity-100"
                    aria-label={`Edit ${item.name}`}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                ) : null}
                {editable ? (
                  <button
                    type="button"
                    onClick={item.onDelete}
                    className="rounded p-1 text-slate-300 opacity-0 transition-opacity hover:bg-rose-50 hover:text-rose-600 group-hover:opacity-100"
                    aria-label={`Remove ${item.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function TaxonomyForm({
  data,
  type,
  designation,
  onCancel,
  onSuccess,
}: {
  data: AdminPayload;
  type: "department" | "designation" | "skill";
  designation?: Designation;
  onCancel: () => void;
  onSuccess: () => void;
}) {
  const [name, setName] = React.useState(designation?.name ?? "");
  const [code, setCode] = React.useState("");
  const [category, setCategory] = React.useState(designation?.category ?? "production");
  const [color, setColor] = React.useState(designation?.color ?? "#4f46e5");
  const [departmentId, setDepartmentId] = React.useState(designation?.departmentId ?? "");
  const [levelId, setLevelId] = React.useState(designation?.levelId ?? "");
  const [error, setError] = React.useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () => {
      const body =
        type === "department"
          ? { name, code, color, description: null }
          : type === "designation"
            ? {
                name,
                category,
                color,
                description: designation?.description ?? null,
                isManagerial: category === "management",
                departmentId: departmentId || null,
                levelId: levelId || null,
              }
            : { name, category: category || "general" };
      if (designation) return apiFetch(`/api/admin/designations/${designation.id}`, { method: "PATCH", body });
      return apiFetch(`/api/admin/${type}s`, { method: "POST", body });
    },
    onSuccess,
    onError: (caught) => setError(caught instanceof ApiError ? caught.message : "Unable to save."),
  });

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        if (name.trim().length < 2) return setError("Enter a name of at least 2 characters.");
        if (type === "department" && code.trim().length < 2) return setError("Enter a short code.");
        mutation.mutate();
      }}
      className="flex flex-col gap-3.5"
    >
      <Field label="Name" required>
        <Input value={name} onChange={(event) => setName(event.target.value)} autoFocus />
      </Field>
      {type === "department" ? (
        <Field label="Code" required hint="Short unique identifier, e.g. TECH.">
          <Input
            value={code}
            onChange={(event) => setCode(event.target.value.toUpperCase())}
            maxLength={16}
          />
        </Field>
      ) : null}
      {type === "designation" ? (
        <>
          <Field label="Department" hint="Leave as “All departments” for titles every department uses.">
            <Select value={departmentId} onChange={(event) => setDepartmentId(event.target.value)}>
              <option value="">All departments</option>
              {data.departments.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Hierarchy level"
            hint={data.levels.length ? undefined : "Add levels in the Crew setup tab first."}
          >
            <Select value={levelId} onChange={(event) => setLevelId(event.target.value)}>
              <option value="">No level</option>
              {data.levels.map((level) => (
                <option key={level.id} value={level.id}>
                  {level.name}
                </option>
              ))}
            </Select>
          </Field>
        </>
      ) : null}
      {type === "designation" ? (
        <Field label="Category">
          <Select value={category} onChange={(event) => setCategory(event.target.value)}>
            {["management", "production", "technical", "operations", "creative"].map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
      {type === "skill" ? (
        <Field label="Category">
          <Input value={category} onChange={(event) => setCategory(event.target.value)} />
        </Field>
      ) : null}
      {type !== "skill" ? <ColorField value={color} onChange={setColor} /> : null}
      {error ? (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-700">
          {error}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel} disabled={mutation.isPending}>
          Cancel
        </Button>
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? "Saving…" : designation ? "Save changes" : "Add"}
        </Button>
      </div>
    </form>
  );
}

function AuditTab({ actorOptions }: { actorOptions: AdminUser[] }) {
  const [page, setPage] = React.useState(1);
  const [entityType, setEntityType] = React.useState("");
  const [actorId, setActorId] = React.useState("");
  const filters = React.useMemo(
    () => ({ page, pageSize: 25, entityType: entityType || undefined, actorId: actorId || undefined }),
    [page, entityType, actorId],
  );
  const { data, isLoading, isFetching } = useAuditLogs(filters);

  const items = data?.items ?? [];
  const totalPages = data?.totalPages ?? 1;

  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
        <div>
          <CardTitle>Audit log</CardTitle>
          <CardDescription>
            Server-generated, append-only record of every administrative action · {data?.total ?? 0} entries
          </CardDescription>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isFetching ? <Spinner /> : null}
          <Select
            value={entityType}
            onChange={(event) => {
              setEntityType(event.target.value);
              setPage(1);
            }}
            className="h-8 w-40 text-xs"
          >
            <option value="">All entities</option>
            {["project", "assignment", "employee", "user", "role", "department", "designation", "skill", "workspace"].map(
              (value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ),
            )}
          </Select>
          <Select
            value={actorId}
            onChange={(event) => {
              setActorId(event.target.value);
              setPage(1);
            }}
            className="h-8 w-40 text-xs"
          >
            <option value="">Any author</option>
            {actorOptions.map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
          </Select>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <SkeletonRegion label="Loading audit log">
            <ListSkeleton rows={6} />
          </SkeletonRegion>
        ) : items.length === 0 ? (
          <EmptyState compact icon={<ShieldCheck />} title="No audit entries" />
        ) : (
          <div className="flex flex-col divide-y divide-slate-100">
            {items.map((entry) => (
              <div key={entry.id} className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                  <ShieldCheck className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <span className="text-[12px] font-medium text-slate-800">{entry.summary}</span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[9px] text-slate-500">
                      {entry.action}
                    </span>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[10px] text-slate-400">
                    <span>{entry.actorName ?? "System"}</span>
                    <span className="font-mono">{entry.entityType}</span>
                    {entry.entityId ? <span className="font-mono">{entry.entityId.slice(0, 8)}</span> : null}
                    <span>{formatDateTime(entry.createdAt, "dd MMM yyyy, HH:mm")}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
      {totalPages > 1 ? (
        <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
          <span>
            Page {page} of {totalPages}
          </span>
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon-sm" disabled={page <= 1} onClick={() => setPage((v) => v - 1)}>
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <Button variant="outline" size="icon-sm" disabled={page >= totalPages} onClick={() => setPage((v) => v + 1)}>
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      ) : null}
    </Card>
  );
}
