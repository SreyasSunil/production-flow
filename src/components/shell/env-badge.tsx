import { APP_ENV, ENV_LABEL } from "@/lib/env";
import { cn } from "@/lib/utils";

const DESCRIPTIONS = {
  local: "Running on this computer for development. Data here is for testing only.",
  demo: "Demo workspace: sample data that can be reset at any time. Don't enter real crew details here.",
} as const;

/**
 * Tells people which copy of the app they're in, so nobody types real crew data into the demo
 * or mistakes the demo for the real thing. Live shows nothing.
 */
export function EnvBadge({ className, compactOnMobile }: { className?: string; compactOnMobile?: boolean }) {
  if (APP_ENV === "live") return null;
  const env = APP_ENV;
  return (
    <span
      title={DESCRIPTIONS[env]}
      aria-label={`${ENV_LABEL[env]} environment. ${DESCRIPTIONS[env]}`}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] ring-1 ring-inset",
        compactOnMobile && "max-sm:gap-0 max-sm:px-1 max-sm:py-1",
        env === "demo"
          ? "bg-amber-100 text-amber-800 ring-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-400/30"
          : "bg-slate-100 text-slate-500 ring-slate-200",
        className,
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", env === "demo" ? "bg-amber-500" : "bg-slate-400")} aria-hidden />
      {/* In the phone top bar the label would squeeze the page title, so only the coloured dot shows there. */}
      <span className={cn(compactOnMobile && "hidden sm:inline")}>{ENV_LABEL[env]}</span>
    </span>
  );
}
