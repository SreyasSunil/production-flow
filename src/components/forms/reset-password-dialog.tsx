"use client";

import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Copy, KeyRound, RefreshCw, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/controls";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { apiFetch, ApiError, queryKeys } from "@/lib/client";
import { generateTemporaryPassword, PasswordRules, passwordMeetsRules } from "@/components/auth/password-field";

type Target = { id: string; name: string; email: string };

/**
 * Admin sets a new password for someone who forgot theirs. The password is shown in plain text
 * on purpose: the admin has to pass it on, and by default it only works until the person signs
 * in and picks their own.
 */
export function ResetPasswordDialog({ target, onClose }: { target: Target | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [password, setPassword] = React.useState("");
  const [requireChange, setRequireChange] = React.useState(true);
  const [signOutEverywhere, setSignOutEverywhere] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!target) return;
    setPassword(generateTemporaryPassword());
    setRequireChange(true);
    setSignOutEverywhere(true);
    setError(null);
  }, [target]);

  const mutation = useMutation({
    mutationFn: () =>
      apiFetch<{ sessionsSignedOut: number }>(`/api/admin/users/${target!.id}/password`, {
        method: "POST",
        body: { password, requireChange, signOutEverywhere },
      }),
    onSuccess: () => {
      toast.success(`Password reset for ${target!.name}.`, {
        description: requireChange
          ? "Give them the new password. They'll choose their own when they sign in."
          : "Give them the new password.",
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.admin });
      onClose();
    },
    onError: (caught) => setError(caught instanceof ApiError ? caught.message : "Unable to reset the password."),
  });

  async function copy() {
    try {
      await navigator.clipboard.writeText(password);
      toast.success("Password copied.");
    } catch {
      toast.warning("Couldn't copy automatically — select the password and copy it.");
    }
  }

  return (
    <Dialog open={!!target} onOpenChange={(open) => !open && onClose()}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Reset password</DialogTitle>
          <DialogDescription>
            {target ? (
              <>
                Set a new password for <span className="font-medium text-slate-700">{target.name}</span> ({target.email}).
              </>
            ) : null}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              setError(null);
              if (!passwordMeetsRules(password)) return setError("The password doesn't meet the requirements yet.");
              mutation.mutate();
            }}
            className="flex flex-col gap-4"
          >
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="reset-password">New password</Label>
              <div className="flex gap-1.5">
                <Input
                  id="reset-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="off"
                  spellCheck={false}
                  className="font-mono"
                  maxLength={128}
                />
                <Button type="button" variant="secondary" size="icon" onClick={copy} aria-label="Copy password">
                  <Copy className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  onClick={() => setPassword(generateTemporaryPassword())}
                  aria-label="Generate another password"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </Button>
              </div>
              <PasswordRules value={password} />
            </div>

            <div className="flex flex-col gap-2.5 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
              <label className="flex cursor-pointer items-start gap-2 text-[12px] text-slate-700">
                <Checkbox
                  checked={requireChange}
                  onCheckedChange={(value) => setRequireChange(value === true)}
                  className="mt-0.5"
                />
                <span>
                  Ask them to choose their own password when they sign in
                  <span className="block text-[11px] text-slate-500">Recommended, so you no longer know their password.</span>
                </span>
              </label>
              <label className="flex cursor-pointer items-start gap-2 text-[12px] text-slate-700">
                <Checkbox
                  checked={signOutEverywhere}
                  onCheckedChange={(value) => setSignOutEverywhere(value === true)}
                  className="mt-0.5"
                />
                <span>
                  Sign them out on all devices
                  <span className="block text-[11px] text-slate-500">Use this if their account may have been misused.</span>
                </span>
              </label>
            </div>

            {error ? (
              <p role="alert" className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-700">
                <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {error}
              </p>
            ) : null}

            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={mutation.isPending}>
                <KeyRound className="h-3.5 w-3.5" /> {mutation.isPending ? "Resetting…" : "Reset password"}
              </Button>
            </div>
          </form>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
