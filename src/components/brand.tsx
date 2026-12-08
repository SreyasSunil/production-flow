"use client";

import * as React from "react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { BrandMark } from "@/components/auth/login-form";
import { APP_AUTHOR, APP_NAME, APP_VERSION, formatBuildDate } from "@/lib/app-info";
import { cn } from "@/lib/utils";

/** The SR_ signature: "SR" plus a baseline bar that blinks like a terminal cursor. */
export function SrMark({ className, onLight }: { className?: string; onLight?: boolean }) {
  return (
    <span className={cn("sr-mark", onLight && "sr-mark--on-light", className)} aria-label="SR">
      <span aria-hidden>SR</span>
      <span className="sr-mark__bar" aria-hidden />
    </span>
  );
}

/** Small "crafted by SR_" credit for the bottom of the sidebar. Opens the About dialog. */
export function CraftedBy({ collapsed }: { collapsed?: boolean }) {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "group flex items-center justify-center gap-1.5 rounded-md py-1 text-[10px] text-slate-500 transition-colors hover:text-slate-300",
          collapsed ? "w-full" : "w-full",
        )}
        aria-label={`About ${APP_NAME}`}
      >
        {!collapsed ? <span>crafted by</span> : null}
        <SrMark className="text-[11px]" />
      </button>
      <AboutDialog open={open} onOpenChange={setOpen} />
    </>
  );
}

export function AboutDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm" className="overflow-hidden">
        <div className="pf-dark-surface relative flex flex-col items-center gap-3 overflow-hidden bg-[#0a0f1d] px-6 pb-6 pt-8 text-center">
          <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-indigo-600/30 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-10 h-56 w-56 rounded-full bg-violet-600/25 blur-3xl" />
          <SrMark className="relative text-4xl" />
          <div className="relative flex items-center gap-2">
            <BrandMark className="h-6 w-6 rounded-md" />
            <DialogTitle className="text-base font-semibold text-white">{APP_NAME}</DialogTitle>
          </div>
          <div className="relative font-mono text-[11px] text-slate-400">
            v{APP_VERSION} · built {formatBuildDate()}
          </div>
        </div>
        <div className="flex flex-col gap-2 px-6 py-5 text-center">
          <DialogDescription className="text-[13px] text-slate-700">
            Designed and developed by <span className="font-semibold">{APP_AUTHOR}</span>{" "}
            <SrMark onLight className="text-[12px] dark:text-indigo-300" />
          </DialogDescription>
          <p className="text-[11px] leading-relaxed text-slate-500">
            Built with Next.js, React, TypeScript, Tailwind CSS, Drizzle ORM and PostgreSQL. Open-source libraries
            are used under their own licences.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Prints the signature in the browser console (F12) once per page load. */
export function ConsoleSignature() {
  React.useEffect(() => {
    const flag = "__pfSignature";
    const w = window as typeof window & Record<string, unknown>;
    if (w[flag]) return;
    w[flag] = true;
    console.log(
      "%cSR%c▁",
      "font: 700 28px ui-monospace, 'Cascadia Code', Consolas, monospace; color:#a5b4fc; letter-spacing:2px;",
      "font: 700 28px ui-monospace, 'Cascadia Code', Consolas, monospace; color:#818cf8;",
    );
    console.log(
      `%c${APP_NAME} — crafted by ${APP_AUTHOR}%c  v${APP_VERSION}`,
      "color:#6366f1; font-weight:600;",
      "color:#94a3b8;",
    );
  }, []);
  return null;
}

/** Mini schedule board: rows of people with bookings sliding into place. Used by the splash. */
export function ScheduleBoard() {
  const rows: Array<Array<{ left: number; width: number; color: string; delay: number }>> = [
    [{ left: 0, width: 42, color: "linear-gradient(90deg,#6366f1,#8b5cf6)", delay: 0 }],
    [
      { left: 28, width: 30, color: "linear-gradient(90deg,#0ea5e9,#38bdf8)", delay: 0.12 },
      { left: 70, width: 26, color: "linear-gradient(90deg,#10b981,#34d399)", delay: 0.36 },
    ],
    [{ left: 14, width: 58, color: "linear-gradient(90deg,#8b5cf6,#c084fc)", delay: 0.22 }],
    [
      { left: 0, width: 22, color: "linear-gradient(90deg,#f59e0b,#fbbf24)", delay: 0.3 },
      { left: 44, width: 40, color: "linear-gradient(90deg,#6366f1,#0ea5e9)", delay: 0.46 },
    ],
  ];
  return (
    <div className="pf-board" aria-hidden>
      <div className="pf-board__head">
        {Array.from({ length: 8 }).map((_, index) => (
          <span key={index} />
        ))}
      </div>
      {rows.map((bars, rowIndex) => (
        <div key={rowIndex} className="pf-board__row">
          <span className="pf-board__avatar" />
          <div className="pf-board__track">
            {bars.map((bar, barIndex) => (
              <span
                key={barIndex}
                className="pf-board__bar"
                style={{
                  left: `${bar.left}%`,
                  width: `${bar.width}%`,
                  background: bar.color,
                  animationDelay: `${bar.delay}s`,
                }}
              />
            ))}
          </div>
        </div>
      ))}
      <span className="pf-board__today" />
    </div>
  );
}

// Pages are usually ready in ~150 ms; this is just long enough to read as intentional.
const SPLASH_MIN_MS = 800;

/**
 * Startup splash: a schedule board filling with bookings while the app loads. Shown once per
 * browser session (the head script hides it on later page loads), never longer than needed
 * once the page is ready, and CSS removes it after 6 s even if scripts fail.
 */
export function Splash() {
  const [phase, setPhase] = React.useState<"visible" | "leaving" | "gone">("visible");

  React.useEffect(() => {
    let seen = false;
    try {
      seen = window.sessionStorage.getItem("pf_splash_seen") === "1";
      window.sessionStorage.setItem("pf_splash_seen", "1");
    } catch {
      /* ignore */
    }
    if (seen) {
      setPhase("gone");
      return;
    }
    const elapsed = performance.now();
    const leave = window.setTimeout(() => setPhase("leaving"), Math.max(0, SPLASH_MIN_MS - elapsed));
    return () => window.clearTimeout(leave);
  }, []);

  React.useEffect(() => {
    if (phase !== "leaving") return;
    const done = window.setTimeout(() => setPhase("gone"), 400);
    return () => window.clearTimeout(done);
  }, [phase]);

  if (phase === "gone") return null;

  return (
    <div
      className={cn("pf-splash", phase === "leaving" && "pf-splash--out")}
      role="status"
      aria-live="polite"
      aria-label={`Loading ${APP_NAME}`}
    >
      <ScheduleBoard />
      <div className="flex flex-col items-center gap-2">
        <div className="flex items-center gap-2">
          <BrandMark className="h-7 w-7" />
          <span className="text-[15px] font-semibold tracking-tight text-white">{APP_NAME}</span>
        </div>
        <div className="pf-splash__status">
          <span>Loading the team calendar…</span>
          <span>Checking availability…</span>
          <span>Lining up productions…</span>
        </div>
      </div>
      <div className="absolute bottom-6 flex items-center gap-1.5 text-[10px] text-slate-500">
        crafted by <SrMark className="text-[11px]" />
      </div>
    </div>
  );
}
