import { redirect } from "next/navigation";
import { CheckCircle2, CalendarRange, GitBranch, ShieldCheck, UsersRound } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { BrandMark, LoginForm } from "@/components/auth/login-form";
import { SrMark } from "@/components/brand";
import { ThemeToggle } from "@/components/theme";

export const metadata = { title: "Sign in" };

const FEATURES = [
  {
    icon: CalendarRange,
    title: "Production team calendar",
    body: "Who is on which production, day by day — day through year.",
  },
  {
    icon: UsersRound,
    title: "Conflict-aware scheduling",
    body: "Place the right people with overlap and availability checks before they happen.",
  },
  {
    icon: GitBranch,
    title: "Immutable change history",
    body: "Every reassignment, extension and override is recorded, attributed and searchable.",
  },
];

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect("/calendar");

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <div className="pf-dark-surface relative hidden overflow-hidden bg-[#0a0f1d] lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div className="pf-grid-bg pointer-events-none absolute inset-0 opacity-[0.18]" />
        <div className="pointer-events-none absolute -right-32 -top-24 h-96 w-96 rounded-full bg-indigo-600/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-40 -left-24 h-96 w-96 rounded-full bg-violet-600/20 blur-3xl" />

        <div className="relative flex items-center gap-2.5">
          <BrandMark className="h-9 w-9" />
          <div>
            <div className="text-sm font-semibold tracking-tight text-white">ProductionFlow</div>
            <div className="text-[11px] text-slate-400">Production team scheduling</div>
          </div>
        </div>

        <div className="relative max-w-lg">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-indigo-200">
            <ShieldCheck className="h-3 w-3" />
            Production-grade resource planning
          </div>
          <h2 className="mt-5 text-3xl font-semibold leading-tight tracking-tight text-white">
            Every production.
            <br />
            Every person.
            <br />
            <span className="text-indigo-300">Every change, recorded.</span>
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-slate-400">
            The simple scheduling workspace for production teams — built around a
            team calendar, a conflict-aware scheduling engine and history that is never silently
            overwritten.
          </p>

          <div className="mt-8 flex flex-col gap-4">
            {FEATURES.map((feature) => (
              <div key={feature.title} className="flex gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.06] ring-1 ring-white/10">
                  <feature.icon className="h-4 w-4 text-indigo-300" />
                </div>
                <div>
                  <div className="text-[13px] font-medium text-white">{feature.title}</div>
                  <div className="mt-0.5 text-xs leading-relaxed text-slate-400">{feature.body}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="relative flex items-center gap-6 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400/80" /> RBAC enforced server-side
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400/80" /> Immutable audit trail
          </span>
        </div>
      </div>

      <div className="relative flex min-h-screen items-center justify-center px-5 py-12">
        <ThemeToggle className="absolute right-4 top-4" />
        <div className="pf-slide-up w-full max-w-sm">
          <LoginForm />
        </div>
        <div className="absolute bottom-5 flex items-center gap-1.5 text-[10px] text-slate-400">
          crafted by <SrMark onLight className="text-[11px] dark:text-indigo-300" />
        </div>
      </div>
    </div>
  );
}
