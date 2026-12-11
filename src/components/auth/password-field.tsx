"use client";

import * as React from "react";
import { Check, Eye, EyeOff, Lock } from "lucide-react";
import { Input, Label } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** The same rule the server enforces (newPasswordSchema in lib/validation.ts). */
export const PASSWORD_RULES: Array<{ label: string; test: (value: string) => boolean }> = [
  { label: "At least 10 characters", test: (value) => value.length >= 10 },
  { label: "A letter", test: (value) => /[A-Za-z]/.test(value) },
  { label: "A number", test: (value) => /[0-9]/.test(value) },
];

export function passwordMeetsRules(value: string) {
  return value.length <= 128 && PASSWORD_RULES.every((rule) => rule.test(value));
}

/** A password box with a show/hide toggle. `autoComplete` tells password managers what it is. */
export function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete,
  autoFocus,
  hint,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: "current-password" | "new-password";
  autoFocus?: boolean;
  hint?: React.ReactNode;
}) {
  const [visible, setVisible] = React.useState(false);
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <Input
          id={id}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          autoFocus={autoFocus}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="pl-9 pr-10"
          maxLength={128}
        />
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600"
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
      {hint}
    </div>
  );
}

/** Live checklist under a new-password box, so people see why it isn't accepted yet. */
export function PasswordRules({ value }: { value: string }) {
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1" aria-label="Password requirements">
      {PASSWORD_RULES.map((rule) => {
        const met = rule.test(value);
        return (
          <li
            key={rule.label}
            className={cn(
              "inline-flex items-center gap-1 text-[11px] transition-colors",
              met ? "text-emerald-600" : "text-slate-400",
            )}
          >
            <Check className={cn("h-3 w-3", met ? "opacity-100" : "opacity-40")} aria-hidden />
            {rule.label}
            <span className="sr-only">{met ? "(done)" : "(not yet)"}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** A strong random password for an admin to hand over (the person must change it on first sign-in). */
export function generateTemporaryPassword() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const bytes = new Uint32Array(14);
  crypto.getRandomValues(bytes);
  let result = Array.from(bytes, (value) => alphabet[value % alphabet.length]).join("");
  // Guarantee the rule's letter + number even on an unlucky draw.
  if (!/[0-9]/.test(result)) result = result.slice(0, -1) + "7";
  if (!/[A-Za-z]/.test(result)) result = "K" + result.slice(1);
  return result;
}
