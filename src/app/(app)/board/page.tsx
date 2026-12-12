"use client";

import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Columns3, LayoutGrid, Rows3, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Avatar } from "@/components/ui/controls";
import { EmptyState, PageHeader, SegmentedControl } from "@/components/ui/layout-bits";
import { SkeletonRegion, TableSkeleton } from "@/components/skeletons";
import { useSession } from "@/components/shell/session";
import { can } from "@/components/shell/nav-config";
import { useBoard, useLookups } from "@/lib/queries";
import { apiFetch, ApiError } from "@/lib/client";
import { addMonthsOnly, formatDate, isWeekendDay, monthBounds, monthLabel, todayDateOnly } from "@/lib/dates";
import { CREW_TYPE_LABELS, CREW_TYPES, LEGEND_CATEGORY_LABELS } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { BoardCell, BoardPayload, LegendCategory } from "@/lib/types";

type Layout = "rows" | "columns";
type Selection = { anchor: { person: number; day: number }; end: { person: number; day: number } } | null;

const LAYOUT_KEY = "crewflow.board.layout";
const PAGE_SIZE = 50;
const TOTAL_ROWS: Array<LegendCategory | "available"> = ["work", "warehouse", "travel", "off", "leave", "sick", "other", "available"];
const TOTAL_LABELS: Record<string, string> = { ...LEGEND_CATEGORY_LABELS, available: "Nothing planned" };
/** Short names and colours for the compact day totals (full names are in the tooltip). Mid tones, so they read on light and dark. */
const TOTAL_SHORT: Record<string, { label: string; color: string }> = {
  work: { label: "Job", color: "#6366f1" },
  warehouse: { label: "WH", color: "#0ea5e9" },
  travel: { label: "Away", color: "#14b8a6" },
  off: { label: "Off", color: "#94a3b8" },
  leave: { label: "Leave", color: "#f59e0b" },
  sick: { label: "Sick", color: "#ef4444" },
  other: { label: "Other", color: "#8b5cf6" },
  available: { label: "Free", color: "#22c55e" },
};

/** Readable text on a coloured cell: dark text on light colours, white on dark ones. */
function textOn(hex: string) {
  const value = hex.replace("#", "");
  if (value.length !== 6) return "#fff";
  const [r, g, b] = [0, 2, 4].map((offset) => parseInt(value.slice(offset, offset + 2), 16) / 255);
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.6 ? "#0f172a" : "#fff";
}

/*
 * Visa counter colours are inline styles on purpose: the dark theme re-points light utility classes,
 * which turned the small counter chip into dark text on a dark chip.
 */
const COUNTER_TEXT: Record<string, string> = { ok: "#0f766e", low: "#b45309", over: "#b91c1c", no_visa: "#b91c1c" };
const COUNTER_FILL: Record<string, string> = { ok: "#0f766e", low: "#d97706", over: "#dc2626", no_visa: "#dc2626" };

function cellTitle(cell: BoardCell | undefined, name: string, date: string) {
  const parts = [`${name} · ${formatDate(date, "EEE dd MMM")}`];
  if (cell) {
    parts.push(cell.code ? `${cell.code} — ${cell.title}` : cell.title);
    if (cell.source === "manual") parts.push(cell.autoCode ? `Typed by hand (CrewFlow would show ${cell.autoCode})` : "Typed by hand");
    else parts.push(cell.source === "job" ? "From the booking" : cell.source === "leave" ? "From approved leave" : "From the trip");
    if (cell.note) parts.push(`Note: ${cell.note}`);
    if (cell.counter) {
      const state =
        cell.counterState === "no_visa"
          ? "no valid visa for this country"
          : cell.counterState === "over"
            ? "over the visa's allowed days"
            : cell.counterState === "low"
              ? "visa days running low"
              : "visa day";
      parts.push(`${cell.counter} (${state})`);
    }
  } else {
    parts.push("Nothing planned");
  }
  return parts.join("\n");
}

export default function BoardPage() {
  const user = useSession();
  const queryClient = useQueryClient();
  const { data: lookups } = useLookups();
  const canEdit = can(user, "board.update");

  const [month, setMonth] = React.useState(() => monthBounds(todayDateOnly()).start);
  const [layout, setLayout] = React.useState<Layout>("rows");
  const [search, setSearch] = React.useState("");
  const [debounced, setDebounced] = React.useState("");
  const [departmentId, setDepartmentId] = React.useState("");
  const [branchId, setBranchId] = React.useState("");
  const [levelId, setLevelId] = React.useState("");
  const [crewType, setCrewType] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [selection, setSelection] = React.useState<Selection>(null);
  const [note, setNote] = React.useState("");

  // Remember the chosen layout on this browser.
  React.useEffect(() => {
    const saved = window.localStorage.getItem(LAYOUT_KEY);
    if (saved === "rows" || saved === "columns") setLayout(saved);
  }, []);
  const changeLayout = (next: Layout) => {
    setLayout(next);
    setSelection(null);
    window.localStorage.setItem(LAYOUT_KEY, next);
  };

  React.useEffect(() => {
    const timer = setTimeout(() => setDebounced(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  const { start, end } = monthBounds(month);
  const filters = {
    from: start,
    to: end,
    q: debounced || undefined,
    departmentId: departmentId || undefined,
    branchId: branchId || undefined,
    levelId: levelId || undefined,
    crewType: crewType || undefined,
    page,
    pageSize: PAGE_SIZE,
  };
  const { data, isLoading, isFetching, isError, refetch } = useBoard(filters);

  // Clear a selection when the data underneath changes shape.
  React.useEffect(() => setSelection(null), [month, debounced, departmentId, branchId, levelId, crewType, page]);
  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelection(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const resetPage = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value);
    setPage(1);
  };

  const bounds = React.useMemo(() => {
    if (!selection) return null;
    return {
      p0: Math.min(selection.anchor.person, selection.end.person),
      p1: Math.max(selection.anchor.person, selection.end.person),
      d0: Math.min(selection.anchor.day, selection.end.day),
      d1: Math.max(selection.anchor.day, selection.end.day),
    };
  }, [selection]);

  const pick = (person: number, day: number, extend: boolean) => {
    if (!canEdit) return;
    setSelection((current) =>
      extend && current ? { anchor: current.anchor, end: { person, day } } : { anchor: { person, day }, end: { person, day } },
    );
  };

  const save = useMutation({
    mutationFn: (legendId: string | null) => {
      if (!data || !bounds) throw new Error("Nothing selected.");
      return apiFetch<{ updated: number }>("/api/board/cells", {
        method: "PUT",
        body: {
          employeeIds: data.people.slice(bounds.p0, bounds.p1 + 1).map((person) => person.id),
          startDate: data.days[bounds.d0],
          endDate: data.days[bounds.d1],
          legendId,
          note: note.trim() || null,
        },
      });
    },
    onSuccess: (_result, legendId) => {
      const legend = lookups?.legends.find((item) => item.id === legendId);
      toast.success(legend ? `Set ${legend.code}.` : "Typed codes cleared — CrewFlow's own values show again.");
      setSelection(null);
      setNote("");
      queryClient.invalidateQueries({ queryKey: ["board"] });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Couldn't update the board."),
  });

  const activeLegends = (lookups?.legends ?? []).filter((legend) => legend.isActive);
  const scoped = <T extends { id: string }>(items: T[] | undefined, allowed: string[] | null | undefined) =>
    (items ?? []).filter((item) => !allowed || allowed.includes(item.id));
  const selectedCount = bounds ? (bounds.p1 - bounds.p0 + 1) * (bounds.d1 - bounds.d0 + 1) : 0;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Schedule"
        title="Status board"
        description="Everyone's code for every day. Jobs, leave and travel fill in by themselves; type WH, OFF and the rest by hand."
        actions={
          <SegmentedControl
            className="shrink-0 whitespace-nowrap"
            value={layout}
            onChange={changeLayout}
            options={[
              { value: "rows", label: "People as rows", icon: <Rows3 /> },
              { value: "columns", label: "People as columns", icon: <Columns3 /> },
            ]}
          />
        }
      />

      <Card className="p-3">
        <div className="flex flex-col gap-2 xl:flex-row xl:items-center">
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" aria-label="Previous month" onClick={() => setMonth(addMonthsOnly(month, -1))}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <div className="min-w-36 text-center text-sm font-semibold text-slate-800" aria-live="polite">
              {monthLabel(month)}
            </div>
            <Button variant="outline" size="icon" aria-label="Next month" onClick={() => setMonth(addMonthsOnly(month, 1))}>
              <ChevronRight className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setMonth(monthBounds(todayDateOnly()).start)}>
              This month
            </Button>
          </div>
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(event) => resetPage(setSearch)(event.target.value)}
              placeholder="Search crew…"
              aria-label="Search crew by name, code or job title"
              className="pl-9"
            />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:flex">
            <Select value={departmentId} onChange={(e) => resetPage(setDepartmentId)(e.target.value)} aria-label="All departments" className="xl:w-40">
              <option value="">All departments</option>
              {scoped(lookups?.departments, lookups?.crewScope.departmentIds).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </Select>
            <Select value={branchId} onChange={(e) => resetPage(setBranchId)(e.target.value)} aria-label="All branches" className="xl:w-36">
              <option value="">All branches</option>
              {scoped(lookups?.branches, lookups?.crewScope.branchIds).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </Select>
            <Select value={levelId} onChange={(e) => resetPage(setLevelId)(e.target.value)} aria-label="All levels" className="xl:w-36">
              <option value="">All levels</option>
              {(lookups?.levels ?? []).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </Select>
            <Select value={crewType} onChange={(e) => resetPage(setCrewType)(e.target.value)} aria-label="All crew types" className="xl:w-36">
              <option value="">All crew types</option>
              {CREW_TYPES.map((type) => (
                <option key={type} value={type}>
                  {CREW_TYPE_LABELS[type]}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <LegendBar legends={activeLegends} />
      </Card>

      {isLoading ? (
        <SkeletonRegion label="Loading the status board">
          <TableSkeleton rows={8} />
        </SkeletonRegion>
      ) : isError || !data ? (
        <EmptyState
          icon={<LayoutGrid />}
          title="The board didn't load"
          description="Check your connection and try again."
          action={
            <Button size="sm" variant="outline" onClick={() => refetch()}>
              Try again
            </Button>
          }
        />
      ) : data.people.length === 0 ? (
        <EmptyState
          icon={<LayoutGrid />}
          title="No crew match these filters"
          description="Clear a filter or search to see more people. Only crew in the departments and branches you look after are shown."
        />
      ) : (
        <>
          {canEdit ? (
            <p className="-mb-2 text-xs text-slate-500">
              Click a day to change it. Shift-click another day to pick a range{layout === "rows" ? " or several people" : ""}. Esc cancels.
            </p>
          ) : null}
          <div className={cn("transition-opacity", isFetching && "opacity-70")}>
            {layout === "rows" ? (
              <RowsBoard data={data} bounds={bounds} canEdit={canEdit} onPick={pick} />
            ) : (
              <ColumnsBoard data={data} bounds={bounds} canEdit={canEdit} onPick={pick} />
            )}
          </div>
          {data.totalPages > 1 ? (
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>
                {data.total} people · page {data.page} of {data.totalPages}. The daily totals count everyone matching the filters.
              </span>
              <div className="flex gap-1">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                  Previous
                </Button>
                <Button variant="outline" size="sm" disabled={page >= data.totalPages} onClick={() => setPage(page + 1)}>
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </>
      )}

      {bounds && data ? (
        <div
          role="dialog"
          aria-label="Set a code"
          // Sticky inside the page column, so it never covers the sidebar.
          className="pf-glass-strong sticky bottom-3 z-40 w-full max-w-4xl self-center rounded-2xl border border-slate-200 p-3 shadow-2xl"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="text-sm font-semibold text-slate-800">
              {bounds.p0 === bounds.p1 ? data.people[bounds.p0]?.name : `${bounds.p1 - bounds.p0 + 1} people`} ·{" "}
              {bounds.d0 === bounds.d1
                ? formatDate(data.days[bounds.d0], "EEE dd MMM")
                : `${formatDate(data.days[bounds.d0], "dd MMM")} – ${formatDate(data.days[bounds.d1], "dd MMM")}`}
              <span className="ml-2 text-xs font-normal text-slate-500">
                {selectedCount} day{selectedCount === 1 ? "" : "s"}
              </span>
            </div>
            <Button variant="ghost" size="icon" aria-label="Cancel" onClick={() => setSelection(null)}>
              <X className="h-4 w-4" />
            </Button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {activeLegends.map((legend) => (
              <button
                key={legend.id}
                type="button"
                disabled={save.isPending}
                onClick={() => save.mutate(legend.id)}
                title={legend.name}
                className="rounded-md px-2.5 py-1 text-xs font-semibold shadow-sm ring-1 ring-black/5 transition hover:scale-105 disabled:opacity-50"
                style={{ background: legend.color, color: textOn(legend.color) }}
              >
                {legend.code}
              </button>
            ))}
            <Button size="sm" variant="outline" disabled={save.isPending} onClick={() => save.mutate(null)}>
              {save.isPending ? "Saving…" : "Clear typed code"}
            </Button>
          </div>
          <Input
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Optional note, e.g. 'covering for Ali'"
            aria-label="Note for these days"
            maxLength={200}
            className="mt-2 h-8 text-xs"
          />
          <p className="mt-1.5 text-[11px] text-slate-500">
            Jobs, approved leave and trips fill in by themselves. A code you type here wins over them; &ldquo;Clear typed code&rdquo; brings
            CrewFlow&rsquo;s own value back. Change travel days on the Travel page so visa days stay right.
          </p>
        </div>
      ) : null}
    </div>
  );
}

function LegendBar({ legends }: { legends: Array<{ id: string; code: string; name: string; color: string }> }) {
  if (!legends.length) return null;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
      {legends.map((legend) => (
        <span key={legend.id} className="inline-flex items-center gap-1">
          <span
            className="rounded px-1.5 py-0.5 text-[10px] font-bold"
            style={{ background: legend.color, color: textOn(legend.color) }}
          >
            {legend.code}
          </span>
          {legend.name}
        </span>
      ))}
      <span className="inline-flex items-center gap-1">
        <span className="rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-bold text-white">GITEX</span>
        Job (the project&rsquo;s board code)
      </span>
      <span className="inline-flex items-center gap-1">
        <span className="rounded px-1.5 py-0.5 text-[10px] font-bold text-white" style={{ background: COUNTER_FILL.ok }}>
          KSA-5
        </span>
        Day 5 on the visa
      </span>
      <span className="inline-flex items-center gap-1">
        <span className="rounded px-1.5 py-0.5 text-[10px] font-bold text-white" style={{ background: COUNTER_FILL.low }}>
          KSA-84
        </span>
        Few days left
      </span>
      <span className="inline-flex items-center gap-1">
        <span className="rounded px-1.5 py-0.5 text-[10px] font-bold text-white" style={{ background: COUNTER_FILL.over }}>
          KSA-?
        </span>
        Over the limit or no visa
      </span>
      <span className="basis-full text-[11px] text-slate-400">
        Day totals: Job = on a job · WH = warehouse · Away = travelling or abroad · Free = nothing planned. Hover a total for the full count.
      </span>
    </div>
  );
}

/**
 * The day's head-count by category as small chips, only for categories that have anyone in them.
 * Stacked for the narrow day cells of the rows layout, in a line for the sheet layout.
 */
function DayTotals({
  totals,
  date,
  stacked,
}: {
  totals: Record<LegendCategory | "available", number> | undefined;
  date: string;
  stacked?: boolean;
}) {
  if (!totals) return null;
  const shown = TOTAL_ROWS.filter((category) => totals[category] > 0);
  const title = [
    formatDate(date, "EEE dd MMM"),
    ...TOTAL_ROWS.map((category) => `${TOTAL_LABELS[category]}: ${totals[category]}`),
  ].join("\n");
  return (
    <div title={title} className={cn("flex gap-1 text-[10px] leading-none tabular-nums", stacked ? "flex-col items-center" : "flex-wrap")}>
      {shown.map((category) => (
        <span key={category} className="inline-flex items-center gap-0.5 whitespace-nowrap rounded px-1 py-0.5" style={{ color: TOTAL_SHORT[category].color, background: `${TOTAL_SHORT[category].color}1f` }}>
          <span className="font-bold">{totals[category]}</span>
          <span className="opacity-80">{TOTAL_SHORT[category].label}</span>
        </span>
      ))}
    </div>
  );
}

type GridProps = {
  data: BoardPayload;
  bounds: { p0: number; p1: number; d0: number; d1: number } | null;
  canEdit: boolean;
  onPick: (person: number, day: number, extend: boolean) => void;
};

function Cell({
  cell,
  title,
  selected,
  weekend,
  today,
  canEdit,
  onPick,
}: {
  cell: BoardCell | undefined;
  title: string;
  selected: boolean;
  weekend: boolean;
  today: boolean;
  canEdit: boolean;
  onPick: (extend: boolean) => void;
}) {
  // A day in the country with nothing else on shows the visa day itself ("KSA-32") as its label.
  const counterOnly = Boolean(cell?.counter && cell.source === "trip" && cell.counter.startsWith(`${cell.code}-`));
  const label = counterOnly ? cell!.counter! : cell?.code;
  const fill = counterOnly ? COUNTER_FILL[cell!.counterState ?? "ok"] : cell?.color;
  const filled = Boolean(cell && label);
  return (
    <td
      className={cn(
        "h-10 min-w-[52px] border-b border-r border-slate-100 p-0.5 text-center align-middle",
        weekend && "bg-slate-50/80",
        today && "bg-indigo-50/60",
      )}
    >
      <button
        type="button"
        title={title}
        aria-label={title.replace(/\n/g, ", ")}
        aria-pressed={selected}
        disabled={!canEdit}
        onClick={(event) => onPick(event.shiftKey)}
        className={cn(
          "relative flex h-full w-full flex-col items-center justify-center rounded-md leading-none transition",
          canEdit && "cursor-pointer hover:ring-2 hover:ring-indigo-300",
          !canEdit && "cursor-default",
          selected && "ring-2 ring-indigo-600 ring-offset-1",
        )}
        style={filled && fill ? { background: fill, color: textOn(fill) } : undefined}
      >
        {filled ? <span className="max-w-[60px] truncate px-0.5 text-[10px] font-bold">{label}</span> : null}
        {cell?.counter && !counterOnly ? (
          <span
            className="mt-0.5 rounded px-0.5 text-[9px] font-bold leading-tight"
            style={{ background: "rgba(255,255,255,0.92)", color: COUNTER_TEXT[cell.counterState ?? "ok"] }}
          >
            {cell.counter}
          </span>
        ) : null}
        {cell?.source === "manual" ? (
          <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-white/90 ring-1 ring-black/20" aria-hidden />
        ) : null}
      </button>
    </td>
  );
}

function PersonLabel({ person }: { person: BoardPayload["people"][number] }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <Avatar name={person.name} color={person.color} size="sm" />
      <div className="min-w-0">
        <div className="truncate text-xs font-semibold text-slate-800">{person.name}</div>
        <div className="truncate text-[10px] text-slate-500">
          {person.designationName}
          {person.branchName ? ` · ${person.branchName}` : ""}
        </div>
      </div>
    </div>
  );
}

function DayHeader({ date }: { date: string }) {
  return (
    <div className="flex flex-col items-center leading-tight">
      <span className="text-[9px] font-medium uppercase text-slate-400">{formatDate(date, "EEE")}</span>
      <span className="text-xs font-semibold text-slate-700">{formatDate(date, "d")}</span>
    </div>
  );
}

function RowsBoard({ data, bounds, canEdit, onPick }: GridProps) {
  const today = todayDateOnly();
  return (
    <div className="pf-scroll max-h-[70vh] overflow-auto rounded-xl border border-slate-200 bg-white">
      <table className="border-separate border-spacing-0 text-sm">
        <thead className="sticky top-0 z-20 bg-white">
          <tr>
            <th className="sticky left-0 z-30 min-w-56 border-b border-r border-slate-200 bg-white px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Crew
            </th>
            {data.days.map((date) => (
              <th
                key={date}
                className={cn(
                  "border-b border-r border-slate-200 px-1 py-1.5",
                  isWeekendDay(date) && "bg-slate-50",
                  date === today && "bg-indigo-50",
                )}
              >
                <DayHeader date={date} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.people.map((person, personIndex) => (
            <tr key={person.id}>
              <th scope="row" className="sticky left-0 z-10 border-b border-r border-slate-200 bg-white px-3 py-1 text-left font-normal">
                <PersonLabel person={person} />
              </th>
              {data.days.map((date, dayIndex) => {
                const cell = data.cells[person.id]?.[date];
                return (
                  <Cell
                    key={date}
                    cell={cell}
                    title={cellTitle(cell, person.name, date)}
                    selected={Boolean(bounds && personIndex >= bounds.p0 && personIndex <= bounds.p1 && dayIndex >= bounds.d0 && dayIndex <= bounds.d1)}
                    weekend={isWeekendDay(date)}
                    today={date === today}
                    canEdit={canEdit}
                    onPick={(extend) => onPick(personIndex, dayIndex, extend)}
                  />
                );
              })}
            </tr>
          ))}
        </tbody>
        {/* One row pinned to the bottom, so the totals stay in view however many people are listed. */}
        <tfoot className="sticky bottom-0 z-20">
          <tr>
            <th
              scope="row"
              className="sticky left-0 z-30 border-r border-t-2 border-slate-200 border-t-slate-300 bg-slate-50 px-3 py-1.5 text-left align-top text-[11px] font-semibold text-slate-600"
            >
              Day totals
              <div className="text-[10px] font-normal text-slate-400">everyone matching the filters</div>
            </th>
            {data.days.map((date) => (
              <td key={date} className="border-r border-t-2 border-slate-100 border-t-slate-300 bg-slate-50 px-0.5 py-1 align-top">
                <DayTotals totals={data.totals[date]} date={date} stacked />
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

/** Like the Google Sheet: one row per day, one column per person. */
function ColumnsBoard({ data, bounds, canEdit, onPick }: GridProps) {
  const today = todayDateOnly();
  return (
    <div className="pf-scroll max-h-[70vh] overflow-auto rounded-xl border border-slate-200 bg-white">
      <table className="border-separate border-spacing-0 text-sm">
        <thead className="sticky top-0 z-20 bg-white">
          <tr>
            <th className="sticky left-0 z-30 min-w-24 border-b border-r border-slate-200 bg-white px-2 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Day
            </th>
            {data.people.map((person) => (
              <th key={person.id} className="min-w-28 max-w-36 border-b border-r border-slate-200 px-2 py-1.5 text-left font-normal">
                <PersonLabel person={person} />
              </th>
            ))}
            {/* Pinned to the right edge, so the totals stay in view however many people there are. */}
            <th className="sticky right-0 z-30 min-w-40 border-b border-l-2 border-slate-200 border-l-slate-300 bg-slate-50 px-2 py-1.5 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Day totals
            </th>
          </tr>
        </thead>
        <tbody>
          {data.days.map((date, dayIndex) => (
            <tr key={date}>
              <th
                scope="row"
                className={cn(
                  "sticky left-0 z-10 border-b border-r border-slate-200 bg-white px-2 py-1 text-left text-xs font-semibold text-slate-700",
                  isWeekendDay(date) && "bg-slate-50",
                  date === today && "bg-indigo-50",
                )}
              >
                {formatDate(date, "EEE dd")}
              </th>
              {data.people.map((person, personIndex) => {
                const cell = data.cells[person.id]?.[date];
                return (
                  <Cell
                    key={person.id}
                    cell={cell}
                    title={cellTitle(cell, person.name, date)}
                    selected={Boolean(bounds && personIndex >= bounds.p0 && personIndex <= bounds.p1 && dayIndex >= bounds.d0 && dayIndex <= bounds.d1)}
                    weekend={isWeekendDay(date)}
                    today={date === today}
                    canEdit={canEdit}
                    onPick={(extend) => onPick(personIndex, dayIndex, extend)}
                  />
                );
              })}
              <td className="sticky right-0 z-10 border-b border-l-2 border-slate-100 border-l-slate-300 bg-slate-50 px-1.5 py-1">
                <DayTotals totals={data.totals[date]} date={date} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
