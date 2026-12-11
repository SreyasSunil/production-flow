"use client";

import { FormCardSkeleton } from "@/components/skeletons";
import * as React from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Bell,
  Building2,
  Command,
  Keyboard,
  Save,
  UserRound,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Field, Select } from "@/components/ui/input";
import { Avatar, Switch } from "@/components/ui/controls";
import { PageHeader, SectionHeader } from "@/components/ui/layout-bits";
import { useSettings } from "@/lib/queries";
import { apiFetch, ApiError, queryKeys } from "@/lib/client";
import { useSession } from "@/components/shell/session";
import { can } from "@/components/shell/nav-config";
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
  const { data, isLoading } = useSettings();

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Preferences"
        title="Settings"
        description="Notifications, workspace defaults and keyboard shortcuts."
      />

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="flex flex-col gap-4 xl:col-span-2">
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
              <CardDescription>Move through CrewFlow without leaving the keyboard.</CardDescription>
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
                <UserRound className="h-4 w-4 text-slate-400" /> Your account
              </CardTitle>
              <CardDescription>Your name, email and password are on My profile.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <Avatar name={user.name} color={user.avatarColor} size="md" />
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-semibold text-slate-800">{user.name}</div>
                  <div className="truncate text-[11px] text-slate-500">{user.roleName}</div>
                </div>
              </div>
              <Link href="/profile" className={cn(buttonVariants({ variant: "secondary", size: "sm" }), "self-start")}>
                Open My profile
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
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

