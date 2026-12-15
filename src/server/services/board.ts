import { and, asc, eq, gte, ilike, inArray, lte, ne, or, sql, type SQL } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import { photoUrl } from "./employees";
import {
  branches,
  crewDayStatus,
  crewLegends,
  crewLevels,
  departments,
  designations,
  employeeAvailability,
  employees,
  projectAssignments,
  projects,
} from "@/server/db/schema";
import type { AuthUser } from "@/lib/auth";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { assertCrewAccess, crewScopeCondition } from "@/server/scope";
import { writeAudit } from "@/server/events";
import { addDaysOnly, daysInclusive, formatDate } from "@/lib/dates";
import { dayCounters } from "@/server/services/travel";
import type { BoardCell, BoardPayload, CrewType, LegendCategory } from "@/lib/types";

type RequestMeta = { ip?: string | null; userAgent?: string | null };

/** Longest range the board loads at once; a month view needs 31, the "two months" view 62. */
export const MAX_BOARD_DAYS = 62;
const CATEGORIES: Array<LegendCategory | "available"> = ["work", "warehouse", "off", "leave", "sick", "travel", "other", "available"];

const day = (value: string | Date | null) => (value ? String(value).slice(0, 10) : null);

function daysBetween(start: string, end: string): string[] {
  const out: string[] = [];
  for (let current = start; current <= end; current = addDaysOnly(current, 1)) out.push(current);
  return out;
}

function assertRange(from: string, to: string) {
  if (from > to) throw new ValidationError("The end date must be on or after the start date.");
  if (daysInclusive(from, to) > MAX_BOARD_DAYS) {
    throw new ValidationError(`Show at most ${MAX_BOARD_DAYS} days at a time.`);
  }
}

export type BoardFilters = {
  from: string;
  to: string;
  q?: string;
  departmentId?: string;
  branchId?: string;
  levelId?: string;
  crewType?: string;
  page: number;
  pageSize: number;
};

/**
 * The crew status board: one cell per person per day. A code typed onto the board wins; otherwise
 * CrewFlow fills in travel days, the job someone is booked on, then approved leave. Days inside a
 * trip abroad also carry the visa day counter (KSA-5).
 */
export async function getBoard(db: AppDatabase, user: AuthUser, filters: BoardFilters): Promise<BoardPayload> {
  const { from, to } = filters;
  assertRange(from, to);
  const days = daysBetween(from, to);

  const conditions: SQL[] = [ne(employees.status, "inactive")];
  const scope = crewScopeCondition(user);
  if (scope) conditions.push(scope);
  if (filters.departmentId) conditions.push(eq(employees.departmentId, filters.departmentId));
  if (filters.branchId) conditions.push(eq(employees.branchId, filters.branchId));
  if (filters.levelId) conditions.push(eq(designations.levelId, filters.levelId));
  if (filters.crewType) conditions.push(eq(employees.crewType, filters.crewType as CrewType));
  if (filters.q) {
    const term = `%${filters.q}%`;
    conditions.push(
      or(ilike(employees.firstName, term), ilike(employees.lastName, term), ilike(employees.employeeCode, term), ilike(designations.name, term))!,
    );
  }

  // Everyone matching the filters feeds the daily totals; only one page of rows is sent back.
  const everyone = await db
    .select({
      id: employees.id,
      firstName: employees.firstName,
      lastName: employees.lastName,
      color: employees.avatarColor,
      photoUpdatedAt: employees.photoUpdatedAt,
      crewType: employees.crewType,
      designationName: designations.name,
      designationColor: designations.color,
      departmentName: departments.name,
      branchName: branches.name,
      levelName: crewLevels.name,
    })
    .from(employees)
    .innerJoin(designations, eq(designations.id, employees.designationId))
    .innerJoin(departments, eq(departments.id, employees.departmentId))
    .leftJoin(branches, eq(branches.id, employees.branchId))
    .leftJoin(crewLevels, eq(crewLevels.id, designations.levelId))
    .where(and(...conditions))
    .orderBy(sql`${crewLevels.rank} asc nulls last`, asc(employees.firstName), asc(employees.lastName));

  const ids = everyone.map((person) => person.id);
  const [legendRows, manual, bookings, leave, counters] = await Promise.all([
    db.select().from(crewLegends),
    ids.length
      ? db
          .select({ employeeId: crewDayStatus.employeeId, day: crewDayStatus.day, legendId: crewDayStatus.legendId, note: crewDayStatus.note })
          .from(crewDayStatus)
          .where(and(inArray(crewDayStatus.employeeId, ids), gte(crewDayStatus.day, from), lte(crewDayStatus.day, to)))
      : [],
    ids.length
      ? db
          .select({
            employeeId: projectAssignments.employeeId,
            startDate: projectAssignments.startDate,
            endDate: projectAssignments.endDate,
            projectName: projects.name,
            projectCode: projects.projectCode,
            boardCode: projects.boardCode,
            color: projects.color,
          })
          .from(projectAssignments)
          .innerJoin(projects, eq(projects.id, projectAssignments.projectId))
          .where(
            and(
              inArray(projectAssignments.employeeId, ids),
              ne(projectAssignments.status, "cancelled"),
              lte(projectAssignments.startDate, to),
              gte(projectAssignments.endDate, from),
            ),
          )
      : [],
    ids.length
      ? db
          .select({
            employeeId: employeeAvailability.employeeId,
            startDate: employeeAvailability.startDate,
            endDate: employeeAvailability.endDate,
            type: employeeAvailability.type,
            reason: employeeAvailability.reason,
          })
          .from(employeeAvailability)
          .where(
            and(
              inArray(employeeAvailability.employeeId, ids),
              eq(employeeAvailability.status, "approved"),
              lte(employeeAvailability.startDate, to),
              gte(employeeAvailability.endDate, from),
            ),
          )
      : [],
    dayCounters(db, ids, from, to),
  ]);

  const legendById = new Map(legendRows.map((legend) => [legend.id, legend]));
  const legendByKey = new Map(legendRows.filter((legend) => legend.systemKey).map((legend) => [legend.systemKey!, legend]));
  const fromLegend = (key: string, fallback: { code: string; name: string; color: string; category: LegendCategory }) => {
    const legend = legendByKey.get(key);
    return legend ? { code: legend.code, name: legend.name, color: legend.color, category: legend.category as LegendCategory } : fallback;
  };

  // Automatic cells first (later sources only fill days that are still empty).
  const auto = new Map<string, Map<string, BoardCell>>();
  const put = (employeeId: string, date: string, cell: BoardCell) => {
    const perPerson = auto.get(employeeId) ?? new Map<string, BoardCell>();
    if (!perPerson.has(date)) perPerson.set(date, cell);
    auto.set(employeeId, perPerson);
  };

  for (const [employeeId, perDay] of counters) {
    for (const [date, counter] of perDay) {
      const key = counter.inTravel ? "travel" : counter.isEntry ? "arriving" : counter.isExit ? "return" : null;
      if (!key) continue;
      const legend = fromLegend(key, {
        code: key.toUpperCase(),
        name: key,
        color: "#14b8a6",
        category: "travel",
      });
      put(employeeId, date, {
        code: legend.code,
        color: legend.color,
        category: legend.category,
        source: "trip",
        title: `${legend.name}${counter.short ? ` · ${counter.short}` : ""}`,
      });
    }
  }
  for (const booking of bookings) {
    const start = day(booking.startDate)! < from ? from : day(booking.startDate)!;
    const end = day(booking.endDate)! > to ? to : day(booking.endDate)!;
    for (const date of daysBetween(start, end)) {
      put(booking.employeeId, date, {
        code: (booking.boardCode || booking.projectCode).toUpperCase(),
        color: booking.color || "#4f46e5",
        category: "work",
        source: "job",
        title: booking.projectName,
      });
    }
  }
  for (const block of leave) {
    if (block.type === "partial") continue;
    const legend = fromLegend(block.type, { code: block.type.toUpperCase(), name: block.type, color: "#f59e0b", category: "leave" });
    const start = day(block.startDate)! < from ? from : day(block.startDate)!;
    const end = day(block.endDate)! > to ? to : day(block.endDate)!;
    for (const date of daysBetween(start, end)) {
      put(block.employeeId, date, {
        code: legend.code,
        color: legend.color,
        category: legend.category,
        source: "leave",
        title: block.reason ? `${legend.name} — ${block.reason}` : legend.name,
      });
    }
  }
  // In the country with nothing else on: show where they are, e.g. "KSA". They're away, not free,
  // so these days add to the travelling / abroad total.
  for (const [employeeId, perDay] of counters) {
    for (const [date, counter] of perDay) {
      if (counter.inTravel) continue;
      put(employeeId, date, { code: counter.short, color: "#0f766e", category: "travel", source: "trip", title: `In ${counter.country}` });
    }
  }

  const cells: Record<string, Record<string, BoardCell>> = {};
  const totals: BoardPayload["totals"] = Object.fromEntries(
    days.map((date) => [date, Object.fromEntries(CATEGORIES.map((category) => [category, 0]))]),
  ) as BoardPayload["totals"];
  const manualByPerson = new Map<string, Map<string, (typeof manual)[number]>>();
  for (const row of manual) {
    const perPerson = manualByPerson.get(row.employeeId) ?? new Map();
    perPerson.set(day(row.day)!, row);
    manualByPerson.set(row.employeeId, perPerson);
  }

  const pageStart = (filters.page - 1) * filters.pageSize;
  const pageIds = new Set(ids.slice(pageStart, pageStart + filters.pageSize));
  for (const id of ids) {
    const row: Record<string, BoardCell> = {};
    for (const date of days) {
      const automatic = auto.get(id)?.get(date) ?? null;
      const typed = manualByPerson.get(id)?.get(date);
      const legend = typed ? legendById.get(typed.legendId) : undefined;
      let cell: BoardCell | null = legend
        ? {
            code: legend.code,
            color: legend.color,
            category: legend.category as LegendCategory,
            source: "manual",
            title: legend.name,
            note: typed?.note ?? null,
            autoCode: automatic?.code ?? null,
          }
        : automatic;
      const counter = counters.get(id)?.get(date);
      if (counter && !counter.inTravel) {
        cell = cell ?? { code: "", color: "#0f766e", category: "travel", source: "trip", title: "" };
        cell = {
          ...cell,
          counter: counter.n !== null ? `${counter.short}-${counter.n}` : `${counter.short}-?`,
          counterState: counter.state,
        };
      }
      totals[date][cell ? cell.category : "available"] += 1;
      if (cell && pageIds.has(id)) row[date] = cell;
    }
    if (pageIds.has(id)) cells[id] = row;
  }

  return {
    from,
    to,
    days,
    people: everyone
      .filter((person) => pageIds.has(person.id))
      .map((person) => ({
        id: person.id,
        name: `${person.firstName} ${person.lastName}`,
        color: person.color,
        photoUrl: photoUrl(person.id, person.photoUpdatedAt),
        designationName: person.designationName,
        designationColor: person.designationColor,
        departmentName: person.departmentName,
        branchName: person.branchName,
        levelName: person.levelName,
        crewType: person.crewType,
      })),
    cells,
    totals,
    total: ids.length,
    page: filters.page,
    totalPages: Math.max(1, Math.ceil(ids.length / filters.pageSize)),
  };
}

/**
 * Types a code onto the board for one or more people over a date range, or clears it (legendId
 * null) so CrewFlow's own value shows again. One audit entry per change, not per cell.
 */
export async function setBoardCells(
  db: AppDatabase,
  user: AuthUser,
  input: { employeeIds: string[]; startDate: string; endDate: string; legendId: string | null; note?: string | null },
  meta: RequestMeta = {},
) {
  assertRange(input.startDate, input.endDate);
  const employeeIds = [...new Set(input.employeeIds)];
  for (const employeeId of employeeIds) await assertCrewAccess(db, user, employeeId);
  const days = daysBetween(input.startDate, input.endDate);

  let legend: typeof crewLegends.$inferSelect | undefined;
  if (input.legendId) {
    [legend] = await db.select().from(crewLegends).where(eq(crewLegends.id, input.legendId)).limit(1);
    if (!legend) throw new NotFoundError("That code no longer exists.");
    if (!legend.isActive) throw new ValidationError(`${legend.code} is switched off. Choose another code.`);
  }

  await db.transaction(async (tx) => {
    if (!legend) {
      await tx
        .delete(crewDayStatus)
        .where(and(inArray(crewDayStatus.employeeId, employeeIds), gte(crewDayStatus.day, input.startDate), lte(crewDayStatus.day, input.endDate)));
      return;
    }
    const values = employeeIds.flatMap((employeeId) =>
      days.map((date) => ({ employeeId, day: date, legendId: legend!.id, note: input.note ?? null, updatedById: user.id })),
    );
    await tx
      .insert(crewDayStatus)
      .values(values)
      .onConflictDoUpdate({
        target: [crewDayStatus.employeeId, crewDayStatus.day],
        set: { legendId: legend.id, note: input.note ?? null, updatedById: user.id, updatedAt: new Date() },
      });
  });

  const people = employeeIds.length === 1 ? "1 person" : `${employeeIds.length} people`;
  const when = input.startDate === input.endDate ? formatDate(input.startDate) : `${formatDate(input.startDate)} – ${formatDate(input.endDate)}`;
  await writeAudit(db, {
    actorId: user.id,
    action: legend ? "board.set" : "board.cleared",
    entityType: "board",
    entityId: employeeIds.length === 1 ? employeeIds[0] : null,
    summary: legend ? `Set ${legend.code} for ${people} on ${when}.` : `Cleared typed codes for ${people} on ${when}.`,
    after: { employeeIds, startDate: input.startDate, endDate: input.endDate, code: legend?.code ?? null, note: input.note ?? null },
    ...meta,
  });
  return { updated: employeeIds.length * days.length };
}
