"use client";

import * as React from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { KeyRound, LaptopMinimal, Lock, Save, ShieldAlert, ShieldCheck, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Field } from "@/components/ui/input";
import { Avatar } from "@/components/ui/controls";
import { ConfirmDialog } from "@/components/dialogs/confirm-dialog";
import { apiFetch, ApiError } from "@/lib/client";
import type { SessionUser } from "@/components/shell/nav-config";
import { PasswordField, PasswordRules, passwordMeetsRules } from "@/components/auth/password-field";

export function ProfileDetailsCard({ user, onSaved }: { user: SessionUser; onSaved: () => void }) {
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
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Unable to update your profile."),
  });

  const dirty = name.trim() !== user.name || email.trim() !== user.email;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-1.5">
          <UserRound className="h-4 w-4 text-slate-400" /> Your details
        </CardTitle>
        <CardDescription>How your name and email appear to everyone in the workspace.</CardDescription>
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
            <div className="text-[11px] text-slate-500">Your initials come from your display name.</div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Display name" required>
              <Input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" />
            </Field>
            <Field label="Email address" required hint="You sign in with this email.">
              <Input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
              />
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
              Undo changes
            </Button>
            <Button type="submit" size="sm" disabled={!dirty || mutation.isPending}>
              <Save className="h-3.5 w-3.5" /> {mutation.isPending ? "Saving…" : "Save details"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

/**
 * Change your own password. With `required`, it's the screen shown after an admin reset:
 * the person can't use the app until they've replaced the temporary password.
 */
export function ChangePasswordCard({ required, onChanged }: { required?: boolean; onChanged?: () => void }) {
  const [currentPassword, setCurrent] = React.useState("");
  const [newPassword, setNext] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      apiFetch<{ otherSessionsSignedOut: number }>("/api/auth/password", {
        method: "POST",
        body: { currentPassword, newPassword },
      }),
    onSuccess: (result) => {
      const others = result?.otherSessionsSignedOut ?? 0;
      toast.success("Password changed.", {
        description:
          others > 0
            ? `You stay signed in here; ${others} other device${others === 1 ? " was" : "s were"} signed out.`
            : "You stay signed in on this device.",
      });
      setCurrent("");
      setNext("");
      setConfirm("");
      setError(null);
      onChanged?.();
    },
    onError: (caught) => setError(caught instanceof ApiError ? caught.message : "Unable to change your password."),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-1.5">
          <Lock className="h-4 w-4 text-slate-400" /> {required ? "Choose a new password" : "Change password"}
        </CardTitle>
        <CardDescription>
          {required
            ? "Your administrator gave you a temporary password. Pick one only you know to continue."
            : "Changing it signs you out on every other device, in case someone else knows your old password."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setError(null);
            if (!currentPassword) return setError(required ? "Enter the temporary password." : "Enter your current password.");
            if (!passwordMeetsRules(newPassword)) return setError("Your new password doesn't meet the requirements yet.");
            if (newPassword !== confirm) return setError("The two new passwords don't match.");
            mutation.mutate();
          }}
          className="flex flex-col gap-3.5"
        >
          <PasswordField
            id="current-password"
            label={required ? "Temporary password" : "Current password"}
            value={currentPassword}
            onChange={setCurrent}
            autoComplete="current-password"
            autoFocus={required}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <PasswordField
              id="new-password"
              label="New password"
              value={newPassword}
              onChange={setNext}
              autoComplete="new-password"
            />
            <PasswordField
              id="confirm-password"
              label="Confirm new password"
              value={confirm}
              onChange={setConfirm}
              autoComplete="new-password"
            />
          </div>
          <PasswordRules value={newPassword} />
          {error ? (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-700"
            >
              <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {error}
            </p>
          ) : null}
          <div className="flex justify-end">
            <Button type="submit" size="sm" disabled={mutation.isPending}>
              <KeyRound className="h-3.5 w-3.5" />
              {mutation.isPending ? "Saving…" : required ? "Save and continue" : "Change password"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

export function OtherDevicesCard() {
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const mutation = useMutation({
    mutationFn: () => apiFetch<{ signedOut: number }>("/api/auth/sessions", { method: "DELETE" }),
    onSuccess: (result) => {
      const count = result?.signedOut ?? 0;
      setConfirmOpen(false);
      if (count === 0) toast.success("You weren't signed in anywhere else.");
      else toast.success(`Signed out of ${count} other device${count === 1 ? "" : "s"}.`);
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Unable to sign out other devices."),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-1.5">
          <LaptopMinimal className="h-4 w-4 text-slate-400" /> Other devices
        </CardTitle>
        <CardDescription>
          Signed in on a shared or lost computer? Sign out everywhere except this browser.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button variant="secondary" size="sm" onClick={() => setConfirmOpen(true)}>
          Sign out of other devices
        </Button>
      </CardContent>
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Sign out of other devices?"
        description="Every other browser and phone signed in to your account will need to sign in again. This one stays signed in."
        confirmLabel={mutation.isPending ? "Signing out…" : "Sign them out"}
        onConfirm={() => mutation.mutate()}
        pending={mutation.isPending}
      />
    </Card>
  );
}

export function AccessCard({ user }: { user: SessionUser }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-1.5">
          <ShieldCheck className="h-4 w-4 text-slate-400" /> Your access
        </CardTitle>
        <CardDescription>Only an administrator can change your role.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-2.5">
        <div className="rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2">
          <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Role</div>
          <div className="text-[12px] font-medium text-slate-700">{user.roleName}</div>
          <div className="mt-1 text-[10px] text-slate-500">
            {user.permissions.length} permission{user.permissions.length === 1 ? "" : "s"} granted
          </div>
        </div>
        {user.employeeName ? (
          <div className="text-[11px] text-slate-500">
            Linked crew profile: <span className="font-medium text-slate-700">{user.employeeName}</span>
            {user.designationName ? ` · ${user.designationName}` : ""}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
