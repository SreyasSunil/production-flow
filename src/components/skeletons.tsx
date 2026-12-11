import * as React from "react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/*
 * Page-shaped skeleton loaders. Each one mirrors the layout it stands in for, so the real
 * content drops into place without the page jumping. Route loading files and the pages'
 * own "data still loading" states use the same skeletons, so navigating shows one smooth
 * placeholder rather than two different ones.
 */

/** One shimmering block. Decorative: the wrapping <SkeletonRegion> carries the label. */
export function Bone({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return <div aria-hidden style={style} className={cn("pf-shimmer rounded-md bg-slate-200/70", className)} />;
}

/** Wrapper that tells screen readers something is loading. */
export function SkeletonRegion({
  label = "Loading",
  className,
  children,
}: {
  label?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div role="status" aria-busy="true" aria-live="polite" className={cn("pf-fade-in", className)}>
      <span className="sr-only">{label}…</span>
      {children}
    </div>
  );
}

const repeat = (count: number) => Array.from({ length: count }, (_, index) => index);

export function PageHeaderSkeleton({ actions = 1 }: { actions?: number }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex flex-col gap-2">
        <Bone className="h-3 w-24" />
        <Bone className="h-7 w-52" />
        <Bone className="h-4 w-80 max-w-[80vw]" />
      </div>
      <div className="flex gap-2">
        {repeat(actions).map((index) => (
          <Bone key={index} className="h-9 w-32 rounded-lg" />
        ))}
      </div>
    </div>
  );
}

export function StatGridSkeleton({ count = 4, className }: { count?: number; className?: string }) {
  return (
    <div className={cn("grid grid-cols-2 gap-3 lg:grid-cols-4", className)}>
      {repeat(count).map((index) => (
        <Card key={index} className="flex items-start justify-between p-4">
          <div className="flex flex-col gap-2">
            <Bone className="h-2.5 w-20" />
            <Bone className="h-6 w-10" />
            <Bone className="h-2.5 w-24" />
          </div>
          <Bone className="h-8 w-8 rounded-lg" />
        </Card>
      ))}
    </div>
  );
}

export function FilterBarSkeleton({ fields = 3 }: { fields?: number }) {
  return (
    <Card className="flex flex-wrap items-center gap-2 p-3">
      <Bone className="h-9 min-w-[200px] flex-1 rounded-lg" />
      {repeat(fields).map((index) => (
        <Bone key={index} className="h-9 w-36 rounded-lg" />
      ))}
    </Card>
  );
}

/** Table with a header row and rows of "name + subtitle, chip, dates, bar, chip, menu". */
export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <Card className="overflow-hidden">
      <div className="flex gap-6 border-b border-slate-100 px-4 py-3">
        {[28, 14, 18, 16, 12].map((width, index) => (
          <Bone key={index} className="h-2.5" style={{ width: `${width}%` }} />
        ))}
      </div>
      <div className="divide-y divide-slate-100">
        {repeat(rows).map((index) => (
          <div key={index} className="flex items-center gap-4 px-4 py-3">
            <Bone className="h-8 w-8 shrink-0 rounded-lg" />
            <div className="flex min-w-0 flex-[2] flex-col gap-1.5">
              <Bone className="h-3 w-3/5" />
              <Bone className="h-2.5 w-2/5" />
            </div>
            <Bone className="hidden h-5 w-16 rounded-full sm:block" />
            <Bone className="hidden h-3 flex-1 md:block" />
            <Bone className="hidden h-1.5 w-24 rounded-full lg:block" />
            <Bone className="h-5 w-12 rounded-full" />
          </div>
        ))}
      </div>
    </Card>
  );
}

/** Crew member cards: avatar, name, email, chips, three figures and a utilisation bar. */
export function PersonCardGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {repeat(count).map((index) => (
        <Card key={index} className="p-3.5">
          <div className="flex items-start gap-3">
            <Bone className="h-11 w-11 shrink-0 rounded-full" />
            <div className="flex flex-1 flex-col gap-1.5">
              <Bone className="h-3.5 w-32" />
              <Bone className="h-2.5 w-40" />
              <div className="mt-1 flex gap-1.5">
                <Bone className="h-5 w-24 rounded-md" />
                <Bone className="h-5 w-14 rounded-md" />
              </div>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3">
            {repeat(3).map((cell) => (
              <div key={cell} className="flex flex-col items-center gap-1.5">
                <Bone className="h-4 w-6" />
                <Bone className="h-2 w-12" />
              </div>
            ))}
          </div>
          <Bone className="mt-3 h-1.5 w-full rounded-full" />
        </Card>
      ))}
    </div>
  );
}

/** Calendar: toolbar, then rows of people with booking bars at varied positions. */
export function CalendarSkeleton({ rows = 6 }: { rows?: number }) {
  const bars = [
    [{ left: 42, width: 38 }],
    [{ left: 8, width: 22 }, { left: 55, width: 30 }],
    [],
    [{ left: 42, width: 46 }],
    [{ left: 20, width: 28 }],
    [{ left: 62, width: 24 }],
    [{ left: 5, width: 40 }],
    [],
  ];
  return (
    <div className="flex flex-col gap-3">
      <Card className="flex flex-wrap items-center gap-2 p-3">
        <Bone className="h-8 w-8 rounded-lg" />
        <Bone className="h-8 w-16 rounded-lg" />
        <Bone className="h-8 w-8 rounded-lg" />
        <Bone className="h-4 w-40" />
        <div className="ml-auto flex gap-2">
          <Bone className="h-8 w-56 rounded-lg" />
          <Bone className="h-8 w-20 rounded-lg" />
        </div>
      </Card>
      <Card className="overflow-hidden">
        <div className="flex border-b border-slate-100">
          <div className="w-40 shrink-0 px-3 py-2.5 sm:w-52">
            <Bone className="h-2.5 w-24" />
          </div>
          <div className="grid flex-1 grid-cols-7 gap-px">
            {repeat(7).map((index) => (
              <div key={index} className="px-2 py-2.5">
                <Bone className="h-2.5 w-8" />
              </div>
            ))}
          </div>
        </div>
        {repeat(rows).map((row) => (
          <div key={row} className="flex items-center border-b border-slate-100 last:border-0">
            <div className="flex w-40 shrink-0 items-center gap-2 px-3 py-2.5 sm:w-52">
              <Bone className="h-7 w-7 shrink-0 rounded-full" />
              <div className="flex flex-1 flex-col gap-1">
                <Bone className="h-2.5 w-20" />
                <Bone className="h-2 w-16" />
              </div>
            </div>
            <div className="relative h-11 flex-1">
              {(bars[row % bars.length] ?? []).map((bar, index) => (
                <Bone
                  key={index}
                  className="absolute top-3 h-5 rounded-md bg-indigo-200/60"
                  style={{ left: `${bar.left}%`, width: `${bar.width}%` }}
                />
              ))}
            </div>
          </div>
        ))}
      </Card>
    </div>
  );
}

/** History: a vertical timeline of change entries. */
export function TimelineSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="flex flex-col">
      {repeat(rows).map((index) => (
        <div key={index} className="flex gap-3 pb-5 last:pb-0">
          <div className="flex flex-col items-center">
            <Bone className="h-7 w-7 rounded-full" />
            {index < rows - 1 ? <div className="mt-1 w-px flex-1 bg-slate-200" /> : null}
          </div>
          <div className="flex flex-1 flex-col gap-1.5 pt-0.5">
            <div className="flex items-center gap-2">
              <Bone className="h-3 w-40" />
              <Bone className="h-4 w-16 rounded-full" />
            </div>
            <Bone className="h-2.5 w-3/4" />
            <Bone className="h-2.5 w-24" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Profile / project detail: back link, title block, stats, tabs and a list card. */
export function DetailSkeleton({ avatar = true }: { avatar?: boolean }) {
  return (
    <div className="flex flex-col gap-5">
      <Bone className="h-3 w-28" />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-center gap-3">
          {avatar ? <Bone className="h-11 w-11 rounded-full" /> : <Bone className="h-11 w-11 rounded-xl" />}
          <div className="flex flex-col gap-2">
            <Bone className="h-2.5 w-28" />
            <Bone className="h-6 w-48" />
            <Bone className="h-3 w-64 max-w-[60vw]" />
          </div>
        </div>
        <div className="flex gap-2">
          <Bone className="h-8 w-24 rounded-lg" />
          <Bone className="h-8 w-24 rounded-lg" />
          <Bone className="h-8 w-16 rounded-lg" />
        </div>
      </div>
      <StatGridSkeleton />
      <div className="flex gap-2">
        {repeat(5).map((index) => (
          <Bone key={index} className="h-7 w-20 rounded-lg" />
        ))}
      </div>
      <Card className="p-5">
        <Bone className="h-3.5 w-36" />
        <Bone className="mt-2 h-2.5 w-56" />
        <div className="mt-5 flex flex-col gap-4">
          {repeat(3).map((index) => (
            <div key={index} className="flex items-center gap-3">
              <Bone className="h-8 w-8 rounded-full" />
              <div className="flex flex-1 flex-col gap-1.5">
                <Bone className="h-3 w-32" />
                <Bone className="h-2.5 w-64 max-w-full" />
              </div>
              <Bone className="h-5 w-16 rounded-full" />
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

/** A chart card: title, then bars rising from a baseline. */
export function ChartCardSkeleton({ className, height = 220 }: { className?: string; height?: number }) {
  const bars = [45, 70, 35, 85, 55, 65, 40, 75, 50, 60, 30, 80];
  return (
    <Card className={cn("p-5", className)}>
      <Bone className="h-3.5 w-36" />
      <Bone className="mt-2 h-2.5 w-52" />
      <ChartBarsSkeleton height={height} bars={bars} />
    </Card>
  );
}

export function ChartBarsSkeleton({
  height = 220,
  bars = [45, 70, 35, 85, 55, 65, 40, 75, 50, 60, 30, 80],
}: {
  height?: number;
  bars?: number[];
}) {
  return (
    <div aria-hidden className="mt-4 flex items-end gap-2 border-b border-slate-100" style={{ height }}>
      {bars.map((value, index) => (
        <div
          key={index}
          className="pf-shimmer flex-1 rounded-t-md bg-indigo-100/80"
          style={{ height: `${value}%` }}
        />
      ))}
    </div>
  );
}

export function AnalyticsSkeleton() {
  return (
    <div className="grid gap-3">
      <StatGridSkeleton />
      <StatGridSkeleton />
      <div className="grid gap-4 xl:grid-cols-3">
        <ChartCardSkeleton className="xl:col-span-2" />
        <ChartCardSkeleton />
      </div>
    </div>
  );
}

/** A card of label + input pairs (settings, admin forms). */
export function FormCardSkeleton({ fields = 4, className }: { fields?: number; className?: string }) {
  return (
    <Card className={cn("p-5", className)}>
      <Bone className="h-3.5 w-40" />
      <Bone className="mt-2 h-2.5 w-60 max-w-full" />
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        {repeat(fields).map((index) => (
          <div key={index} className="flex flex-col gap-1.5">
            <Bone className="h-2.5 w-24" />
            <Bone className="h-9 w-full rounded-lg" />
          </div>
        ))}
      </div>
    </Card>
  );
}

/** Rows of icon + two lines (notifications, simple lists). */
export function ListSkeleton({ rows = 4, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-3", className)}>
      {repeat(rows).map((index) => (
        <div key={index} className="flex items-start gap-3">
          <Bone className="h-7 w-7 shrink-0 rounded-full" />
          <div className="flex flex-1 flex-col gap-1.5">
            <Bone className="h-3 w-4/5" />
            <Bone className="h-2.5 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}
