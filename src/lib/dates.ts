import {
  addDays,
  addMonths,
  differenceInCalendarDays,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  endOfYear,
  format,
  isSameDay,
  isSameMonth,
  isWeekend,
  parseISO,
  startOfMonth,
  startOfWeek,
  startOfYear,
} from "date-fns";

export const DAY_MS = 86_400_000;

/** A calendar date string, `YYYY-MM-DD`. */
export type DateOnly = string;

/** Parse a `YYYY-MM-DD` string as a LOCAL noon date (avoids TZ drift). */
export function parseDateOnly(value: string | Date): Date {
  if (value instanceof Date) {
    return new Date(value.getFullYear(), value.getMonth(), value.getDate(), 12);
  }
  const [y, m, d] = value.slice(0, 10).split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1, 12);
}

/** Format a Date or date string into `YYYY-MM-DD`. */
export function toDateOnly(value: string | Date): DateOnly {
  if (typeof value === "string") return value.slice(0, 10);
  return format(value, "yyyy-MM-dd");
}

export function todayDateOnly(): DateOnly {
  return format(new Date(), "yyyy-MM-dd");
}

export function formatDate(value: string | Date | null | undefined, pattern = "dd MMM yyyy"): string {
  if (!value) return "—";
  return format(parseDateOnly(value), pattern);
}

export function formatDateTime(value: string | Date | null | undefined, pattern = "dd MMM yyyy, HH:mm"): string {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  return format(date, pattern);
}

export function formatRange(start: string, end: string, pattern = "dd MMM yyyy") {
  if (toDateOnly(start) === toDateOnly(end)) return formatDate(start, pattern);
  const sameMonth = format(parseDateOnly(start), "yyyy-MM") === format(parseDateOnly(end), "yyyy-MM");
  if (sameMonth) {
    return `${format(parseDateOnly(start), "dd")}–${format(parseDateOnly(end), pattern)}`;
  }
  return `${formatDate(start, pattern)} → ${formatDate(end, pattern)}`;
}

export function daysInclusive(start: string, end: string) {
  return differenceInCalendarDays(parseDateOnly(end), parseDateOnly(start)) + 1;
}

export function eachDay(start: string, end: string): Date[] {
  return eachDayOfInterval({ start: parseDateOnly(start), end: parseDateOnly(end) });
}

export function rangesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string) {
  return toDateOnly(aStart) <= toDateOnly(bEnd) && toDateOnly(bStart) <= toDateOnly(aEnd);
}

export function isDateWithin(date: string, start: string, end: string) {
  const d = toDateOnly(date);
  return d >= toDateOnly(start) && d <= toDateOnly(end);
}

export function startOfWeekMonday(value: Date | string): DateOnly {
  return toDateOnly(startOfWeek(parseDateOnly(value), { weekStartsOn: 1 }));
}

export function endOfWeekSunday(value: Date | string): DateOnly {
  return toDateOnly(endOfWeek(parseDateOnly(value), { weekStartsOn: 1 }));
}

export function monthGrid(value: Date | string) {
  const date = parseDateOnly(value);
  const start = startOfWeek(startOfMonth(date), { weekStartsOn: 1 });
  const end = endOfWeek(endOfMonth(date), { weekStartsOn: 1 });
  return eachDayOfInterval({ start, end });
}

export function monthLabel(value: Date | string) {
  return format(parseDateOnly(value), "MMMM yyyy");
}

export function addDaysOnly(value: string, amount: number): DateOnly {
  return format(addDays(parseDateOnly(value), amount), "yyyy-MM-dd");
}

export function addMonthsOnly(value: string, amount: number): DateOnly {
  return format(addMonths(parseDateOnly(value), amount), "yyyy-MM-dd");
}

export function addYear(value: string, amount: number): DateOnly {
  return format(new Date(parseDateOnly(value).getFullYear() + amount, 0, 1, 12), "yyyy-MM-dd");
}

export function enumerateMonths(year: number) {
  return Array.from({ length: 12 }, (_, index) => new Date(year, index, 1, 12));
}

export function isoWeekNumber(date: Date) {
  const target = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNumber = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNumber);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  return Math.ceil(((target.getTime() - yearStart.getTime()) / DAY_MS + 1) / 7);
}

export function isToday(value: Date | string) {
  return isSameDay(parseDateOnly(value), new Date());
}

export function isCurrentMonth(value: Date | string) {
  return isSameMonth(parseDateOnly(value), new Date());
}

export function isWeekendDay(value: Date | string) {
  return isWeekend(parseDateOnly(value));
}

export function relativeFromToday(value: string | Date) {
  const target = parseDateOnly(value);
  const now = new Date();
  const days = differenceInCalendarDays(target, new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12));
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days === -1) return "Yesterday";
  if (days > 0) return `in ${days} days`;
  return `${Math.abs(days)} days ago`;
}

export function monthBounds(value: string | Date) {
  const date = parseDateOnly(value);
  return { start: toDateOnly(startOfMonth(date)), end: toDateOnly(endOfMonth(date)) };
}

export function yearBounds(value: string | Date) {
  const date = parseDateOnly(value);
  return { start: toDateOnly(startOfYear(date)), end: toDateOnly(endOfYear(date)) };
}

export function parseIsoSafe(value: string | null | undefined) {
  if (!value) return null;
  const parsed = parseISO(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function durationLabel(start: string, end: string) {
  const days = daysInclusive(start, end);
  if (days === 1) return "1 day";
  if (days < 7) return `${days} days`;
  const weeks = Math.round((days / 7) * 10) / 10;
  return weeks === 1 ? "1 week" : `${weeks} weeks`;
}

export function percentThrough(start: string, end: string, at = todayDateOnly()) {
  const total = daysInclusive(start, end);
  const elapsed = Math.min(Math.max(daysInclusive(start, at), 0), total);
  return Math.round((elapsed / total) * 100);
}
