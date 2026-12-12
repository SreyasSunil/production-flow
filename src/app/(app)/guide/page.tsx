import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clock3,
  FolderKanban,
  History,
  MousePointerClick,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/layout-bits";

export const metadata = { title: "Quick start" };

const STEPS = [
  {
    title: "Add your crew",
    body: "Create a profile for each crew member. Pick their department and designation so the calendar groups them correctly.",
    href: "/team?new=1",
    action: "Add crew member",
    icon: Users,
    accent: "bg-emerald-50 text-emerald-700 ring-emerald-100",
  },
  {
    title: "Create a project",
    body: "Give the project a name, dates and a status. That is all you need before scheduling people on it.",
    href: "/projects?new=1",
    action: "New project",
    icon: FolderKanban,
    accent: "bg-indigo-50 text-indigo-700 ring-indigo-100",
  },
  {
    title: "Schedule someone",
    body: "Choose a person, a project and the dates they are needed. CrewFlow checks availability before saving.",
    href: "/calendar?new=1",
    action: "Schedule someone",
    icon: CalendarDays,
    accent: "bg-sky-50 text-sky-700 ring-sky-100",
  },
];

const DAILY = [
  {
    title: "Read the calendar",
    body: "The Team view lists every person and their bookings for the week. Switch to Week or Month for a wider view.",
    icon: CalendarDays,
  },
  {
    title: "Move a booking",
    body: "Drag a coloured bar to new dates, or drag its edge to extend it. Every move is recorded automatically.",
    icon: MousePointerClick,
  },
  {
    title: "Catch clashes early",
    body: "Conflicts and leave appear in red and amber. The assignment form blocks double-bookings by default.",
    icon: Clock3,
  },
  {
    title: "Fill in the status board",
    body: "Jobs, leave and trips fill in by themselves. Click a day to mark WH, OFF or SICK; shift-click to cover a range.",
    icon: Clock3,
  },
  {
    title: "Watch visa days",
    body: "Trips abroad count days on the visa (KSA-1, KSA-2…). CrewFlow warns as they run low and stops bookings past the limit.",
    icon: ShieldCheck,
  },
  {
    title: "Review the record",
    body: "History shows who changed what, when and why. Entries cannot be quietly edited or deleted.",
    icon: History,
  },
];

const ROLES = [
  {
    name: "Project Manager",
    note: "Owns the project, its dates and its budget.",
    className: "border-indigo-200 bg-indigo-50 text-indigo-800",
  },
  {
    name: "Production Manager",
    note: "Runs production staffing and day-to-day scheduling.",
    className: "border-sky-200 bg-sky-50 text-sky-800",
  },
  {
    name: "Production Coordinator",
    note: "Keeps the schedule and crew availability up to date.",
    className: "border-teal-200 bg-teal-50 text-teal-800",
  },
  {
    name: "Project Coordinator",
    note: "Follows assigned projects and coordinates with the team.",
    className: "border-amber-200 bg-amber-50 text-amber-800",
  },
];

export default function GuidePage() {
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Getting started"
        title="Quick start"
        description="A crew calendar with no clutter. Three short steps get you from an empty workspace to a live schedule."
        actions={
          <Link
            href="/calendar"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-indigo-700"
          >
            Open calendar <ArrowRight className="h-4 w-4" />
          </Link>
        }
      />

      <Card className="overflow-hidden border-indigo-100 bg-gradient-to-br from-indigo-50/90 via-white to-white">
        <div className="flex items-center gap-2 border-b border-indigo-100/80 px-4 py-3">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <p className="text-sm font-semibold text-slate-900">Set up in three steps</p>
            <p className="text-[11px] text-slate-500">Takes about five minutes with your crew list to hand.</p>
          </div>
        </div>
        <div className="grid gap-3 p-4 md:grid-cols-3">
          {STEPS.map((step, index) => (
            <div key={step.title} className="flex flex-col rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
              <div className="flex items-center gap-2">
                <span className={`flex h-8 w-8 items-center justify-center rounded-lg ring-1 ring-inset ${step.accent}`}>
                  <step.icon className="h-4 w-4" />
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  Step {index + 1}
                </span>
              </div>
              <p className="mt-2.5 text-sm font-semibold text-slate-900">{step.title}</p>
              <p className="mt-1 flex-1 text-xs leading-relaxed text-slate-500">{step.body}</p>
              <Link
                href={step.href}
                className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-indigo-700 hover:underline"
              >
                {step.action} <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ))}
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[1.25fr_1fr]">
        <Card className="p-4">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-slate-400" />
            <h2 className="text-sm font-semibold text-slate-900">Everyday use</h2>
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {DAILY.map((item) => (
              <div key={item.title} className="rounded-lg border border-slate-200 bg-slate-50/50 p-3">
                <item.icon className="h-4 w-4 text-indigo-500" />
                <p className="mt-1.5 text-[12px] font-semibold text-slate-800">{item.title}</p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">{item.body}</p>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-slate-400" />
            <h2 className="text-sm font-semibold text-slate-900">Starting designations</h2>
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            Four designations are ready to use. They are ordered by responsibility.
          </p>
          <div className="mt-3 flex flex-col gap-2">
            {ROLES.map((role) => (
              <div key={role.name} className={`rounded-lg border px-3 py-2 ${role.className}`}>
                <div className="text-[12px] font-semibold">{role.name}</div>
                <div className="text-[11px] opacity-80">{role.note}</div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
            Crew members do not sign in. Logins are for the <strong>Super Admin</strong> (access control and
            settings), <strong>Heads of Department</strong> (crew, projects, allocations and replacements) and{" "}
            <strong>Higher Authorities</strong> (read-only monitoring).
          </p>
        </Card>
      </div>

      <Card className="p-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-emerald-500" />
          <h2 className="text-sm font-semibold text-slate-900">Built to be trusted</h2>
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          {[
            "Permissions are enforced on the server, not just hidden in the interface.",
            "Every assignment change is stored with the person, time and reason.",
            "Conflicts are checked against leave and existing bookings before saving.",
          ].map((item) => (
            <div key={item} className="flex items-start gap-2 rounded-lg border border-slate-200 p-3">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
              <span className="text-[11px] leading-relaxed text-slate-600">{item}</span>
            </div>
          ))}
        </div>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <p className="text-xs text-slate-500">
          Need the full reference? <span className="font-medium text-slate-700">QUICK_START.md</span> in the project
          folder covers the same steps.
        </p>
        <div className="flex items-center gap-2">
          <Link
            href="/team"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50"
          >
            Team
          </Link>
          <Link
            href="/projects"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50"
          >
            Projects
          </Link>
          <Link
            href="/calendar"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-medium text-white hover:bg-slate-800 dark:bg-indigo-500 dark:hover:bg-indigo-400"
          >
            Calendar <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
