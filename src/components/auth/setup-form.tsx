"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Building2, Mail, ShieldAlert, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { apiFetch, ApiError } from "@/lib/client";
import { APP_NAME } from "@/lib/app-info";
import { BrandMark } from "@/components/auth/login-form";
import { PasswordField, PasswordRules, passwordMeetsRules } from "@/components/auth/password-field";

/** First run of a new workspace: name the organisation and create the first Super Admin. */
export function SetupForm() {
  const router = useRouter();
  const [companyName, setCompanyName] = React.useState("");
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (!passwordMeetsRules(password)) return setError("Your password doesn't meet the requirements yet.");
    if (password !== confirm) return setError("The two passwords don't match.");
    setPending(true);
    try {
      await apiFetch("/api/auth/setup", { method: "POST", body: { companyName, name, email, password } });
      router.replace("/calendar");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Setup didn't finish. Please try again.");
      setPending(false);
    }
  }

  return (
    <div className="pf-card rounded-2xl p-6 sm:p-8">
      <div className="mb-6 flex items-center gap-2.5">
        <BrandMark />
        <span className="text-base font-semibold tracking-tight text-slate-900">{APP_NAME}</span>
      </div>
      <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-indigo-500">First-time setup</div>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">Set up your workspace</h1>
      <p className="mt-1 text-sm text-slate-500">
        You&apos;re the first person here, so you&apos;ll be the administrator. You can invite everyone else
        afterwards from Administration.
      </p>

      <form onSubmit={submit} className="mt-6 flex flex-col gap-4">
        <IconInput
          id="companyName"
          label="Organisation name"
          icon={<Building2 />}
          value={companyName}
          onChange={setCompanyName}
          autoComplete="organization"
          placeholder="e.g. Northwind Events"
          autoFocus
        />
        <IconInput id="name" label="Your name" icon={<UserRound />} value={name} onChange={setName} autoComplete="name" />
        <IconInput
          id="email"
          label="Work email"
          type="email"
          icon={<Mail />}
          value={email}
          onChange={setEmail}
          autoComplete="email"
          placeholder="you@company.com"
        />
        <PasswordField
          id="password"
          label="Password"
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          hint={<PasswordRules value={password} />}
        />
        <PasswordField id="confirm" label="Confirm password" value={confirm} onChange={setConfirm} autoComplete="new-password" />

        {error ? (
          <div role="alert" className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        <Button type="submit" size="lg" disabled={pending} className="mt-1 w-full">
          {pending ? "Setting up…" : "Create workspace"}
          {!pending ? <ArrowRight className="h-4 w-4" /> : null}
        </Button>
      </form>
    </div>
  );
}

function IconInput({
  id,
  label,
  icon,
  value,
  onChange,
  type = "text",
  autoComplete,
  placeholder,
  autoFocus,
}: {
  id: string;
  label: string;
  icon: React.ReactElement<{ className?: string }>;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  autoComplete?: string;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        {React.cloneElement(icon, {
          className: "pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400",
        })}
        <Input
          id={id}
          type={type}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          autoComplete={autoComplete}
          placeholder={placeholder}
          autoFocus={autoFocus}
          className="pl-9"
          required
        />
      </div>
    </div>
  );
}
