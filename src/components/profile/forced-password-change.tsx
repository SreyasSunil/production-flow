"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/client";
import { APP_NAME } from "@/lib/app-info";
import { BrandMark } from "@/components/auth/login-form";
import { EnvBadge } from "@/components/shell/env-badge";
import { ThemeToggle } from "@/components/theme";
import { ChangePasswordCard } from "@/components/profile/profile-cards";

/**
 * Shown instead of the app after an admin reset. The server also refuses every other request
 * until the password is changed (requireApiUser), so this screen is the only way forward.
 */
export function ForcedPasswordChange({ name }: { name: string }) {
  const router = useRouter();
  const [signingOut, setSigningOut] = React.useState(false);

  async function signOut() {
    setSigningOut(true);
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
    } catch {
      /* the cookie is cleared server-side either way */
    }
    router.replace("/login");
    router.refresh();
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center px-5 py-12">
      <div className="absolute right-4 top-4 flex items-center gap-2">
        <EnvBadge />
        <ThemeToggle />
      </div>
      <main id="main" className="pf-slide-up w-full max-w-xl">
        <div className="mb-5 flex items-center gap-2.5">
          <BrandMark />
          <span className="text-base font-semibold tracking-tight text-slate-900">{APP_NAME}</span>
        </div>
        <h1 className="mb-1 text-xl font-semibold tracking-tight text-slate-900">Welcome, {name.split(" ")[0]}</h1>
        <p className="mb-5 text-sm text-slate-500">One quick step before you continue.</p>
        <ChangePasswordCard required onChanged={() => router.refresh()} />
        <div className="mt-4 flex justify-center">
          <Button variant="ghost" size="sm" onClick={signOut} disabled={signingOut}>
            <LogOut className="h-3.5 w-3.5" /> {signingOut ? "Signing out…" : "Not you? Sign out"}
          </Button>
        </div>
      </main>
    </div>
  );
}
