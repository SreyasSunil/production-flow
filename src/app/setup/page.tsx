import { redirect } from "next/navigation";
import { getDb } from "@/server/db/client";
import { isSetupNeeded } from "@/server/services/setup";
import { SetupForm } from "@/components/auth/setup-form";
import { SrMark } from "@/components/brand";
import { ThemeToggle } from "@/components/theme";
import { EnvBadge } from "@/components/shell/env-badge";

export const metadata = { title: "Set up your workspace" };
export const dynamic = "force-dynamic";

export default async function SetupPage() {
  // Once anyone exists, setup is closed for good: send people to sign in.
  if (!(await isSetupNeeded(await getDb()))) redirect("/login");

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-5 py-12">
      <div className="pointer-events-none absolute -right-32 -top-24 h-96 w-96 rounded-full bg-indigo-500/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 -left-24 h-96 w-96 rounded-full bg-violet-500/10 blur-3xl" />
      <div className="absolute right-4 top-4 flex items-center gap-2">
        <EnvBadge />
        <ThemeToggle />
      </div>
      <div className="pf-slide-up relative w-full max-w-md">
        <SetupForm />
      </div>
      <div className="absolute bottom-5 flex items-center gap-1.5 text-[10px] text-slate-400">
        crafted by <SrMark onLight className="text-[11px] dark:text-indigo-300" />
      </div>
    </div>
  );
}
