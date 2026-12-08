"use client";

import { FormCardSkeleton } from "@/components/skeletons";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Bell,
  Building2,
  Check,
  Command,
  Keyboard,
  Lock,
  Save,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Field, Select } from "@/components/ui/input";
import { Avatar, Switch } from "@/components/ui/controls";
import { PageHeader, SectionHeader } from "@/components/ui/layout-bits";
import { useSettings } from "@/lib/queries";
import { apiFetch, ApiError, queryKeys } from "@/lib/client";
import { useSession } from "@/components/shell/session";
import { can, type SessionUser } from "@/components/shell/nav-config";
import type { SettingsPayload } from "@/lib/types";
import { cn } from "@/lib/utils";

const SHORTCUTS = [
  { keys: ["⌘", "K"], alternate: "Ctrl K", label: "Open search" },
  { keys: ["/"], label: "Search from anywhere" },
  { keys: ["Esc"], label: "Close dialog or search" },
];

const TIMEZONES = [
  "Asia/Qatar",
  "Asia/Dubai",
  "Asia/Riyadh",
  "Europe/London",
  "Europe/Berlin",
  "America/New_York",
  "America/Los_Angeles",
  "Asia/Singapore",
  "Australia/Sydney",
  "UTC",
];

export default function SettingsPage() {
  const user = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data, isLoading } = useSettings();

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Preferences"
        title="Settings"
        description="Manage your profile, security, notifications and workspace defaults."
      />

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="flex flex-col gap-4 xl:col-span-2">
          <ProfileCard
            user={user}
            onSaved={() => {
              router.refresh();
              queryClient.invalidateQueries({ queryKey: queryKeys.settings });
            }}
          />
          <PasswordCard />
          {isLoading || !data ? (
            <FormCardSkeleton fields={4} />
          ) : (
            <NotificationsCard settings={data} />
          )}
          {can(user, "admin.settings") ? (
            isLoading || !data ? <FormCardSkeleton fields={6} /> : <WorkspaceCard settings={data} />
          ) : null}
        </div>

        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5">
                <Keyboard className="h-4 w-4 text-slate-400" /> Keyboard shortcuts
              </CardTitle>
              <CardDescription>Move through ProductionFlow without leaving the keyboard.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              {SHORTCUTS.map((shortcut) => (
                <div key={shortcut.label} className="flex items-center justify-between gap-3">
                  <span className="text-[12px] text-slate-600">{shortcut.label}</span>
                  <span className="flex shrink-0 items-center gap-1">
                    {shortcut.keys.map((key) => (
                      <kbd
                        key={key}
                        className="inline-flex h-5 min-w-[20px] items-center justify-center rounded border border-slate-200 bg-slate-50 px-1 font-sans text-[10px] font-semibold text-slate-500 shadow-sm"
                      >
                        {key}
                      </kbd>
                    ))}
                  </span>
                </div>
              ))}
              <p className="mt-1 rounded-lg bg-slate-50 px-2.5 py-2 text-[10px] leading-relaxed text-slate-500">
                Tip: press <Command className="inline h-3 w-3" /> K anywhere to jump to a project, team member or
                page.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-slate-400" /> Access &amp; role
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2.5">
              <div className="flex items-center gap-3">
                <Avatar name={user.name} color={user.avatarColor} size="md" />
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-semibold text-slate-800">{user.name}</div>
                  <div className="truncate text-[11px] text-slate-500">{user.email}</div>
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Role</div>
                <div className="text-[12px] font-medium text-slate-700">{user.roleName}</div>
                <div className="mt-1 text-[10px] text-slate-500">
                  {user.permissions.length} permission{user.permissions.length === 1 ? "" : "s"} granted
                </div>
              </div>
              {user.employeeName ? (
                <div className="text-[11px] text-slate-500">
                  Linked team profile: <span className="font-medium text-slate-700">{user.employeeName}</span>
                  {user.designationName ? ` · ${user.designationName}` : ""}
                </div>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function ProfileCard({ user, onSaved }: { user: SessionUser; onSaved: () => void }) {
  const [name, setName] = React.useState(user.name);
  const [email, setEmail] = React.useState(user.email);

  const mutation = useMutation({
    mutationFn: () =>
      apiFetch("/api/settings?section=profile", {
        method: "PUT",
        body: { name: name.trim(), email: email.trim() },
      }),
    onSuccess: () => {
      toast.success("Profile updated.");
      onSaved();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Unable to update profile."),
  });

  const dirty = name.trim() !== user.name || email.trim() !== user.email;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-1.5">
          <UserRound className="h-4 w-4 text-slate-400" /> Your profile
        </CardTitle>
        <CardDescription>How your name and email appear across the workspace.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!name.trim() || !email.trim()) return;
            mutation.mutate();
          }}
          className="flex flex-col gap-3.5"
        >
          <div className="flex items-center gap-3">
            <Avatar name={name || user.name} color={user.avatarColor} size="lg" />
            <div className="text-[11px] text-slate-500">
              Avatar initials are derived from your display name.
              <div className="mt-0.5 font-mono text-[10px] text-slate-400">{user.id.slice(0, 8)}</div>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Display name" required>
              <Input value={name} onChange={(event) => setName(event.target.value)} />
            </Field>
            <Field label="Email address" required>
              <Input type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
            </Field>
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setName(user.name);
                setEmail(user.email);
              }}
              disabled={!dirty || mutation.isPending}
            >
              Reset
            </Button>
            <Button type="submit" size="sm" disabled={!dirty || mutation.isPending}>
              <Save className="h-3.5 w-3.5" /> {mutation.isPending ? "Saving…" : "Save profile"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function PasswordCard() {
  const [currentPassword, setCurrent] = React.useState("");
  const [newPassword, setNext] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      apiFetch("/api/auth/password", { method: "POST", body: { currentPassword, newPassword } }),
    onSuccess: () => {
      toast.success("Password changed. Other sessions were signed out.");
      setCurrent("");
      setNext("");
      setConfirm("");
      setError(null);
    },
    onError: (caught) => setError(caught instanceof ApiError ? caught.message : "Unable to change password."),
  });

  const strong = newPassword.length >= 10 && /[A-Za-z]/.test(newPassword) && /[0-9]/.test(newPassword);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-1.5">
          <Lock className="h-4 w-4 text-slate-400" /> Password &amp; security
        </CardTitle>
        <CardDescription>Use at least 10 characters with a letter and a number.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setError(null);
            if (!currentPassword) return setError("Enter your current password.");
            if (!strong) return setError("The new password must be 10+ characters and include a letter and number.");
            if (newPassword !== confirm) return setError("The new passwords do not match.");
            mutation.mutate();
          }}
          className="flex flex-col gap-3.5"
        >
          <Field label="Current password" required>
            <Input
              type="password"
              value={currentPassword}
              onChange={(event) => setCurrent(event.target.value)}
              autoComplete="current-password"
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="New password" required>
              <Input
                type="password"
                value={newPassword}
                onChange={(event) => setNext(event.target.value)}
                autoComplete="new-password"
              />
            </Field>
            <Field label="Confirm new password" required>
              <Input
                type="password"
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                autoComplete="new-password"
              />
            </Field>
          </div>
          {newPassword ? (
            <div className="flex flex-wrap gap-2">
              <Requirement met={newPassword.length >= 10} label="10+ characters" />
              <Requirement met={/[A-Za-z]/.test(newPassword)} label="A letter" />
              <Requirement met={/[0-9]/.test(newPassword)} label="A number" />
              {confirm ? <Requirement met={newPassword === confirm} label="Passwords match" /> : null}
            </div>
          ) : null}
          {error ? (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-700">
              {error}
            </p>
          ) : null}
          <div className="flex justify-end">
            <Button type="submit" size="sm" disabled={mutation.isPending}>
              {mutation.isPending ? "Updating…" : "Update password"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function NotificationsCard({ settings }: { settings: SettingsPayload }) {
  const queryClient = useQueryClient();
  const [prefs, setPrefs] = React.useState(settings.notifications);

  React.useEffect(() => {
    setPrefs(settings.notifications);
  }, [settings.notifications]);

  const mutation = useMutation({
    mutationFn: () =>
      apiFetch("/api/settings?section=notifications", { method: "PUT", body: { ...prefs } }),
    onSuccess: () => {
      toast.success("Notification preferences saved.");
      queryClient.invalidateQueries({ queryKey: queryKeys.settings });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Unable to save preferences."),
  });

  const rows: Array<{ key: keyof SettingsPayload["notifications"]; title: string; description: string }> = [
    {
      key: "conflictAlerts",
      title: "Conflict alerts",
      description: "Notify me when a double-booking or leave clash is detected.",
    },
    {
      key: "assignmentChanges",
      title: "Assignment changes",
      description: "Notify me whenever team members are added, replaced or rescheduled.",
    },
    {
      key: "dailyDigest",
      title: "Daily digest",
      description: "A morning summary of productions starting and team availability.",
    },
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-1.5">
          <Bell className="h-4 w-4 text-slate-400" /> Notifications
        </CardTitle>
        <CardDescription>Choose which scheduling events reach you.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {rows.map((row) => (
          <label
            key={row.key}
            className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2.5"
          >
            <span className="min-w-0">
              <span className="block text-[12px] font-medium text-slate-800">{row.title}</span>
              <span className="mt-0.5 block text-[11px] text-slate-500">{row.description}</span>
            </span>
            <Switch
              checked={!!prefs[row.key]}
              onCheckedChange={(value) =>
                setPrefs((current) => ({ ...current, [row.key]: value }))
              }
            />
          </label>
        ))}
        <div className="flex items-end justify-between gap-3">
          <Field label="Reminder lead time" hint="Days before a production start to send a reminder.">
            <Select
              value={String(prefs.reminderDays)}
              onChange={(event) =>
                setPrefs((current) => ({ ...current, reminderDays: Number(event.target.value) }))
              }
              className="w-40"
            >
              {[1, 2, 3, 5, 7, 14].map((days) => (
                <option key={days} value={days}>
                  {days} day{days === 1 ? "" : "s"}
                </option>
              ))}
            </Select>
          </Field>
          <Button size="sm" onClick={() => mutation.mutate()} disabled={mutation.isPending}>
            <Save className="h-3.5 w-3.5" /> {mutation.isPending ? "Saving…" : "Save preferences"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function WorkspaceCard({ settings }: { settings: SettingsPayload }) {
  const queryClient = useQueryClient();
  const [workspace, setWorkspace] = React.useState(settings.workspace);

  React.useEffect(() => {
    setWorkspace(settings.workspace);
  }, [settings.workspace]);

  const mutation = useMutation({
    mutationFn: () =>
      apiFetch("/api/admin/settings", {
        method: "PUT",
        body: { entries: [{ key: "workspace", value: workspace }] },
      }),
    onSuccess: () => {
      toast.success("Workspace settings saved.");
      queryClient.invalidateQueries({ queryKey: queryKeys.settings });
      queryClient.invalidateQueries({ queryKey: queryKeys.admin });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Unable to save workspace."),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-1.5">
          <Building2 className="h-4 w-4 text-slate-400" /> Workspace defaults
        </CardTitle>
        <CardDescription>
          Applied across the organisation. Only administrators can change these values.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            mutation.mutate();
          }}
          className="flex flex-col gap-3.5"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Company name">
              <Input
                value={workspace.companyName}
                onChange={(event) => setWorkspace((c) => ({ ...c, companyName: event.target.value }))}
              />
            </Field>
            <Field label="Timezone">
              <Select
                value={workspace.timezone}
                onChange={(event) => setWorkspace((c) => ({ ...c, timezone: event.target.value }))}
              >
                {TIMEZONES.map((zone) => (
                  <option key={zone} value={zone}>
                    {zone}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Currency">
              <Select
                value={workspace.currency}
                onChange={(event) => setWorkspace((c) => ({ ...c, currency: event.target.value }))}
              >
                {["QAR", "AED", "SAR", "USD", "EUR", "GBP"].map((currency) => (
                  <option key={currency} value={currency}>
                    {currency}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Date format">
              <Select
                value={workspace.dateFormat}
                onChange={(event) => setWorkspace((c) => ({ ...c, dateFormat: event.target.value }))}
              >
                {["dd MMM yyyy", "dd/MM/yyyy", "MM/dd/yyyy", "yyyy-MM-dd"].map((format) => (
                  <option key={format} value={format}>
                    {format}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Working days" hint="Days counted toward team capacity and utilisation.">
            <div className="flex flex-wrap gap-1.5">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day, index) => {
                const value = index + 1;
                const active = workspace.workingDays.includes(value);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() =>
                      setWorkspace((current) => ({
                        ...current,
                        workingDays: active
                          ? current.workingDays.filter((item) => item !== value)
                          : [...current.workingDays, value].sort(),
                      }))
                    }
                    className={cn(
                      "rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors",
                      active
                        ? "border-indigo-200 bg-indigo-50 text-indigo-700"
                        : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50",
                    )}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </Field>
          <div className="flex justify-end">
            <Button type="submit" size="sm" disabled={mutation.isPending}>
              <Save className="h-3.5 w-3.5" /> {mutation.isPending ? "Saving…" : "Save workspace"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function Requirement({ met, label }: { met: boolean; label: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ring-1 ring-inset",
        met
          ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
          : "bg-slate-50 text-slate-500 ring-slate-200",
      )}
    >
      {met ? <Check className="h-2.5 w-2.5" /> : null}
      {label}
    </span>
  );
}
