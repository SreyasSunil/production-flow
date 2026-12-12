"use client";

import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Columns3, LayoutGrid, Maximize2, Minimize2, Rows3, Search, X } from "lucide-react";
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
import { isDialogOpen, isSequencePending, isTypingTarget } from "@/lib/shortcuts";
import type { BoardCell, BoardPayload, CrewType, LegendCategory } from "@/lib/types";

type Layout = "rows" | "columns";
type Selection = { anchor: { person: number; day: number }; end: { person: number; day: number } } | null;

const LAYOUT_KEY = "crewflow.board.layout";
// Enough for a department at a time in the narrow sheet layout; the daily totals always count everyone.
const PAGE_SIZE = 100;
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
  const searchRef = React.useRef<HTMLInputElement>(null);
  // Full screen fills the window with the board and hides the menu and top bar. The browser's own full screen (no tabs or
  // address bar) is asked for on the whole page, not just the board, so dialogs and toasts (which open outside it) still show.
  const [full, setFull] = React.useState(false);
  const enterFull = () => {
    setFull(true);
    document.documentElement.requestFullscreen?.().catch(() => undefined);
  };
  const exitFull = () => {
    setFull(false);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
  };
  // Leaving the browser's full screen (Esc or F11) also leaves the board's.
  React.useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement) setFull(false);
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  React.useEffect(() => {
    if (!full) return;
    // Stop the page behind from scrolling while the board covers it.
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [full]);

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

  // The latest values for the keyboard handler, which is attached once.
  const keys = React.useRef({ data, selection, layout, canEdit, activeLegends, save, full });
  keys.current = { data, selection, layout, canEdit, activeLegends, save, full };

  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        // First Esc drops the selection, the next one leaves full screen.
        if (keys.current.selection) setSelection(null);
        else if (keys.current.full && !isDialogOpen()) exitFull();
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (isTypingTarget(event.target) || isDialogOpen() || isSequencePending()) return;
      const { data: board, selection: current, layout: shape, canEdit: editable, activeLegends: codes, save: saver } = keys.current;

      if (event.key === ",") return setMonth((value) => addMonthsOnly(value, -1));
      if (event.key === ".") return setMonth((value) => addMonthsOnly(value, 1));
      if (event.key === "t") return setMonth(monthBounds(todayDateOnly()).start);
      if (event.key === "l") return changeLayout(shape === "rows" ? "columns" : "rows");
      if (event.key === "z") return keys.current.full ? exitFull() : enterFull();
      if (event.key === "f") {
        event.preventDefault();
        searchRef.current?.focus();
        return;
      }
      if (!board || !editable || !board.people.length) return;

      // Arrows follow the screen: in the sheet layout people run across and days run down.
      const step: Record<string, [number, number]> =
        shape === "rows"
          ? { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }
          : { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
      const move = step[event.key];
      if (move) {
        event.preventDefault();
        const clamp = (value: number, max: number) => Math.max(0, Math.min(max, value));
        let target: { person: number; day: number };
        if (!current) {
          const todayIndex = board.days.indexOf(todayDateOnly());
          target = { person: 0, day: todayIndex >= 0 ? todayIndex : 0 };
          setSelection({ anchor: target, end: target });
        } else {
          target = {
            person: clamp(current.end.person + move[0], board.people.length - 1),
            day: clamp(current.end.day + move[1], board.days.length - 1),
          };
          setSelection(event.shiftKey ? { anchor: current.anchor, end: target } : { anchor: target, end: target });
        }
        requestAnimationFrame(() => {
          document.querySelector(`[data-cell="${target.person}-${target.day}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
        });
        return;
      }
      if (!current || saver.isPending) return;
      if (/^[1-9]$/.test(event.key)) {
        const legend = codes[Number(event.key) - 1];
        if (legend) {
          event.preventDefault();
          saver.mutate(legend.id);
        }
        return;
      }
      if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        saver.mutate(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // changeLayout, enterFull and exitFull only touch state setters, storage and the document, so attaching once is safe.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      className={cn(
        "flex flex-col",
        // Scrolls only as a fallback on short screens, where the board keeps a usable minimum height.
        full ? "fixed inset-0 z-50 gap-3 overflow-y-auto bg-[var(--color-canvas)] p-3 sm:p-4" : "gap-4",
      )}
    >
      <PageHeader
        eyebrow="Schedule"
        title="Status board"
        // The description is dropped in full screen to leave the room to the board.
        description={
          full ? undefined : "Everyone's code for every day. Jobs, leave and travel fill in by themselves; type WH, OFF and the rest by hand."
        }
        actions={
          <div className="flex shrink-0 items-center gap-2">
            <SegmentedControl
              className="shrink-0 whitespace-nowrap"
              value={layout}
              onChange={changeLayout}
              options={[
                { value: "rows", label: "People as rows", icon: <Rows3 /> },
                { value: "columns", label: "People as columns", icon: <Columns3 /> },
              ]}
            />
            <Button
              variant="outline"
              size="sm"
              onClick={full ? exitFull : enterFull}
              title={full ? "Leave full screen (Esc or z)" : "Fill the screen with the board (z)"}
              aria-pressed={full}
            >
              {full ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              <span className="hidden sm:inline">{full ? "Exit full screen" : "Full screen"}</span>
            </Button>
          </div>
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
              ref={searchRef}
              placeholder="Search crew…  (f)"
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
        {/* On small screens the key would push the board out of view, so full screen leaves it out there. */}
        <LegendBar legends={activeLegends} className={full ? "hidden lg:flex" : undefined} />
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
          {canEdit && !full ? (
            <p className="-mb-2 text-xs text-slate-500">
              Click a day to change it. Shift-click another day to pick a range or several people. Arrow keys move, 1–9 set a code, Del
              clears it, Esc cancels. Press ? for all shortcuts.
            </p>
          ) : null}
          <div className={cn("transition-opacity", isFetching && "opacity-70", full && "min-h-[55dvh] flex-1")}>
            {layout === "rows" ? (
              <RowsBoard data={data} bounds={bounds} canEdit={canEdit} onPick={pick} fill={full} />
            ) : (
              <ColumnsBoard data={data} bounds={bounds} canEdit={canEdit} onPick={pick} fill={full} />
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
            {activeLegends.map((legend, index) => (
              <button
                key={legend.id}
                type="button"
                disabled={save.isPending}
                onClick={() => save.mutate(legend.id)}
                title={index < 9 ? `${legend.name} (key ${index + 1})` : legend.name}
                className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold shadow-sm ring-1 ring-black/5 transition hover:scale-105 disabled:opacity-50"
                style={{ background: legend.color, color: textOn(legend.color) }}
              >
                {index < 9 ? (
                  <span className="rounded bg-black/20 px-1 font-mono text-[9px] leading-tight" aria-hidden>
                    {index + 1}
                  </span>
                ) : null}
                {legend.code}
              </button>
            ))}
            <Button size="sm" variant="outline" disabled={save.isPending} onClick={() => save.mutate(null)} title="Clear typed code (Del)">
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

function LegendBar({ legends, className }: { legends: Array<{ id: string; code: string; name: string; color: string }>; className?: string }) {
  if (!legends.length) return null;
  return (
    <div className={cn("mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-slate-100 pt-3 text-[11px] text-slate-500", className)}>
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
  nowrap,
}: {
  totals: Record<LegendCategory | "available", number> | undefined;
  date: string;
  stacked?: boolean;
  /** One line, for the short rows of the sheet layout. */
  nowrap?: boolean;
}) {
  if (!totals) return null;
  const shown = TOTAL_ROWS.filter((category) => totals[category] > 0);
  const title = [
    formatDate(date, "EEE dd MMM"),
    ...TOTAL_ROWS.map((category) => `${TOTAL_LABELS[category]}: ${totals[category]}`),
  ].join("\n");
  return (
    <div
      title={title}
      className={cn("flex leading-none tabular-nums", stacked ? "flex-col items-center gap-1 text-[10px]" : nowrap ? "flex-nowrap gap-0.5 text-[9px]" : "flex-wrap gap-1 text-[10px]")}
    >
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
  /** Full screen: the grid takes all the height that is left instead of a share of the window. */
  fill?: boolean;
};

function Cell({
  cell,
  cellId,
  dense,
  title,
  selected,
  weekend,
  today,
  canEdit,
  onPick,
}: {
  cell: BoardCell | undefined;
  /** "person-day" position, so the keyboard can scroll the picked cell into view. */
  cellId: string;
  /** Sheet layout: narrow, short, square cells. */
  dense?: boolean;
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
        "border-b border-r text-center align-middle",
        dense ? "h-[22px] w-16 min-w-16 max-w-16 border-slate-200 p-0" : "h-10 min-w-[52px] border-slate-100 p-0.5",
        weekend && (dense ? "bg-slate-100/70" : "bg-slate-50/80"),
        today && "bg-indigo-50/60",
      )}
    >
      <button
        type="button"
        data-cell={cellId}
        title={title}
        aria-label={title.replace(/\n/g, ", ")}
        aria-pressed={selected}
        disabled={!canEdit}
        onClick={(event) => onPick(event.shiftKey)}
        className={cn(
          "relative flex h-full w-full flex-col items-center justify-center leading-none transition focus-visible:outline-none",
          dense ? "rounded-none" : "rounded-md",
          canEdit && (dense ? "cursor-pointer hover:ring-2 hover:ring-inset hover:ring-indigo-300" : "cursor-pointer hover:ring-2 hover:ring-indigo-300"),
          !canEdit && "cursor-default",
          selected && (dense ? "z-[1] ring-2 ring-inset ring-indigo-600" : "ring-2 ring-indigo-600 ring-offset-1"),
        )}
        style={filled && fill ? { background: fill, color: textOn(fill) } : undefined}
      >
        {filled ? (
          <span className={cn("truncate px-0.5 font-bold", dense ? "max-w-16 text-[9px] uppercase" : "max-w-[60px] text-[10px]")}>{label}</span>
        ) : null}
        {cell?.counter && !counterOnly ? (
          <span
            className={cn("rounded px-0.5 font-bold leading-tight", dense ? "mt-px text-[8px] leading-[9px]" : "mt-0.5 text-[9px]")}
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
      <Avatar name={person.name} color={person.color} src={person.photoUrl} size="sm" />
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

function RowsBoard({ data, bounds, canEdit, onPick, fill }: GridProps) {
  const today = todayDateOnly();
  return (
    <div className={cn("pf-scroll overflow-auto rounded-xl border border-slate-200 bg-white", fill ? "h-full" : "max-h-[70vh]")}>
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
                    cellId={`${personIndex}-${dayIndex}`}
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

/** Short tag under each name, like the sheet's LOCAL / MISSION / FL row. */
const CREW_TYPE_TAG: Record<CrewType, { label: string; color: string }> = {
  staff: { label: "Staff", color: "#475569" },
  freelancer: { label: "Freelance", color: "#b45309" },
  mission_visa: { label: "Mission", color: "#0f766e" },
  other: { label: "Other", color: "#7c3aed" },
};

/** A column header like the sheet: photo, job title band, name and crew type. */
function SheetPersonHeader({ person }: { person: BoardPayload["people"][number] }) {
  const tag = CREW_TYPE_TAG[person.crewType];
  return (
    <div className="flex w-16 flex-col" title={`${person.name}\n${person.designationName} · ${person.departmentName}${person.branchName ? ` · ${person.branchName}` : ""}`}>
      <div className="relative h-16 w-16 overflow-hidden" style={{ background: person.color }}>
        {person.photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- small signed-in image; next/image adds nothing here
          <img src={person.photoUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-base font-bold text-white/90">
            {person.name
              .split(" ")
              .map((part) => part[0])
              .slice(0, 2)
              .join("")
              .toUpperCase()}
          </span>
        )}
      </div>
      <div
        className="truncate px-0.5 py-[2px] text-center text-[8px] font-bold uppercase leading-tight"
        style={{ background: person.designationColor, color: textOn(person.designationColor) }}
      >
        {person.designationName}
      </div>
      <div className="line-clamp-2 flex h-[22px] items-center justify-center px-0.5 text-center text-[9px] font-semibold uppercase leading-[10px] text-slate-800">
        {person.name}
      </div>
      <div className="pb-0.5 text-center text-[8px] font-bold uppercase tracking-wide" style={{ color: tag.color }}>
        {tag.label}
      </div>
    </div>
  );
}

/**
 * Like the Google Sheet: one row per day, one narrow column per person with their photo on top, so
 * a whole team fits on screen. Totals stay pinned on the right.
 */
const TOTALS_KEY = "crewflow.board.totals";

function ColumnsBoard({ data, bounds, canEdit, onPick, fill }: GridProps) {
  const today = todayDateOnly();
  // The totals column can fold to a thin strip to make room for about three more people.
  const [showTotals, setShowTotals] = React.useState(true);
  React.useEffect(() => {
    if (window.localStorage.getItem(TOTALS_KEY) === "hidden") setShowTotals(false);
  }, []);
  const toggleTotals = () => {
    setShowTotals((value) => {
      window.localStorage.setItem(TOTALS_KEY, value ? "hidden" : "shown");
      return !value;
    });
  };
  return (
    <div className={cn("pf-scroll overflow-auto rounded-xl border border-slate-200 bg-white", fill ? "h-full" : "max-h-[78vh]")}>
      <table className="border-separate border-spacing-0 text-sm">
        <thead className="sticky top-0 z-20 bg-white">
          <tr>
            <th className="sticky left-0 z-30 w-16 min-w-16 border-b border-r border-slate-200 bg-white px-1.5 align-bottom text-left text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              <div className="pb-1">
                {data.total} crew
                <div className="font-normal normal-case tracking-normal text-slate-400">Day</div>
              </div>
            </th>
            {data.people.map((person) => (
              <th key={person.id} className="w-16 min-w-16 max-w-16 border-b border-r border-slate-200 bg-white p-0 align-top font-normal">
                <SheetPersonHeader person={person} />
              </th>
            ))}
            {/* Pinned to the right edge, so the totals stay in view however many people there are. */}
            <th
              className={cn(
                "sticky right-0 z-30 border-b border-l-2 border-slate-200 border-l-slate-300 bg-slate-50 align-bottom text-left text-[10px] font-semibold uppercase tracking-wide text-slate-500",
                showTotals ? "px-2" : "w-7 px-0",
              )}
            >
              <button
                type="button"
                onClick={toggleTotals}
                aria-expanded={showTotals}
                title={showTotals ? "Fold the day totals to make room for more people" : "Show the day totals"}
                className={cn(
                  "mb-1 rounded text-[10px] font-semibold uppercase tracking-wide text-slate-500 hover:text-indigo-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500",
                  !showTotals && "mx-auto block [writing-mode:vertical-rl]",
                )}
              >
                {showTotals ? "Day totals ›" : "‹ Totals"}
              </button>
            </th>
          </tr>
        </thead>
        <tbody>
          {data.days.map((date, dayIndex) => (
            <tr key={date}>
              <th
                scope="row"
                className={cn(
                  "sticky left-0 z-10 whitespace-nowrap border-b border-r border-slate-200 bg-white px-1.5 text-left text-[10px] font-semibold text-slate-700",
                  isWeekendDay(date) && "bg-slate-100",
                  date === today && "bg-indigo-100 text-indigo-800",
                )}
              >
                {formatDate(date, "EEE dd")}
              </th>
              {data.people.map((person, personIndex) => {
                const cell = data.cells[person.id]?.[date];
                return (
                  <Cell
                    key={person.id}
                    dense
                    cellId={`${personIndex}-${dayIndex}`}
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
              <td
                className={cn(
                  "sticky right-0 z-10 whitespace-nowrap border-b border-l-2 border-slate-100 border-l-slate-300 bg-slate-50",
                  showTotals ? "px-1" : "w-7 px-0",
                )}
              >
                {showTotals ? <DayTotals totals={data.totals[date]} date={date} nowrap /> : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
