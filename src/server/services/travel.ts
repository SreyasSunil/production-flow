import { and, asc, eq, gte, inArray, lte, ne, or, sql, type SQL } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import {
  branches,
  crewTrips,
  departments,
  employees,
  employeeVisas,
  projectAssignments,
  projects,
  venues,
  visaTypes,
} from "@/server/db/schema";
import type { AuthUser } from "@/lib/auth";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "@/lib/errors";
import { assertCrewAccess, crewScopeCondition } from "@/server/scope";
import { writeAudit } from "@/server/events";
import { addDaysOnly, daysInclusive, formatDate, todayDateOnly } from "@/lib/dates";
import { countryName, countryShort, sameCountry } from "@/lib/countries";
import type { Conflict, TripRow, VisaDayUsage } from "@/lib/types";

type RequestMeta = { ip?: string | null; userAgent?: string | null };

const day = (value: string | Date | null) => (value ? String(value).slice(0, 10) : null);

function daysBetween(start: string, end: string): string[] {
  const out: string[] = [];
  for (let current = start; current <= end; current = addDaysOnly(current, 1)) out.push(current);
  return out;
}

/* ------------------------------------------------------------------ */
/* Visa day counting                                                   */
/* ------------------------------------------------------------------ */

type VisaInfo = {
  id: string;
  employeeId: string;
  visaTypeName: string;
  country: string | null;
  entries: "single" | "multiple";
  issuedOn: string | null;
  expiresOn: string | null;
  allowedDays: number | null;
  stayWarnDays: number;
};

async function loadVisas(db: AppDatabase, employeeIds: string[]): Promise<VisaInfo[]> {
  if (!employeeIds.length) return [];
  const rows = await db
    .select({
      id: employeeVisas.id,
      employeeId: employeeVisas.employeeId,
      visaTypeName: visaTypes.name,
      country: visaTypes.country,
      entries: visaTypes.entries,
      issuedOn: employeeVisas.issuedOn,
      expiresOn: employeeVisas.expiresOn,
      allowedDays: visaTypes.allowedDays,
      stayWarnDays: visaTypes.stayWarnDays,
    })
    .from(employeeVisas)
    .innerJoin(visaTypes, eq(visaTypes.id, employeeVisas.visaTypeId))
    .where(inArray(employeeVisas.employeeId, employeeIds));
  return rows.map((row) => ({ ...row, issuedOn: day(row.issuedOn), expiresOn: day(row.expiresOn) }));
}

/**
 * The visa a trip should count against: one for that country that is valid on the entry day.
 * Visas with a day allowance win over ones without, then the one that lasts longest.
 */
function pickVisa(visas: VisaInfo[], employeeId: string, country: string, entryDate: string): VisaInfo | null {
  const candidates = visas.filter(
    (visa) =>
      visa.employeeId === employeeId &&
      sameCountry(visa.country, country) &&
      (!visa.issuedOn || visa.issuedOn <= entryDate) &&
      (!visa.expiresOn || visa.expiresOn >= entryDate),
  );
  candidates.sort(
    (a, b) =>
      Number(b.allowedDays !== null) - Number(a.allowedDays !== null) ||
      (b.expiresOn ?? "9999").localeCompare(a.expiresOn ?? "9999"),
  );
  return candidates[0] ?? null;
}

type TripSpan = { id: string; employeeId: string; employeeVisaId: string | null; entryDate: string; exitDate: string; country: string };

async function loadTripSpans(db: AppDatabase, employeeIds: string[]): Promise<TripSpan[]> {
  if (!employeeIds.length) return [];
  const rows = await db
    .select({
      id: crewTrips.id,
      employeeId: crewTrips.employeeId,
      employeeVisaId: crewTrips.employeeVisaId,
      entryDate: crewTrips.entryDate,
      exitDate: crewTrips.exitDate,
      country: crewTrips.country,
    })
    .from(crewTrips)
    .where(inArray(crewTrips.employeeId, employeeIds))
    .orderBy(asc(crewTrips.entryDate));
  return rows.map((row) => ({ ...row, entryDate: day(row.entryDate)!, exitDate: day(row.exitDate)! }));
}

/** Days counted on each visa: every day of every trip made on it, arrival and departure included. */
function countedDays(trips: TripSpan[]) {
  const byVisa = new Map<string, Set<string>>();
  for (const trip of trips) {
    if (!trip.employeeVisaId) continue;
    const set = byVisa.get(trip.employeeVisaId) ?? new Set<string>();
    for (const date of daysBetween(trip.entryDate, trip.exitDate)) set.add(date);
    byVisa.set(trip.employeeVisaId, set);
  }
  return byVisa;
}

function usageFor(visa: VisaInfo, days: Set<string> | undefined, today = todayDateOnly()): VisaDayUsage {
  const all = [...(days ?? [])];
  const used = all.length;
  const usedToDate = all.filter((date) => date <= today).length;
  const remaining = visa.allowedDays !== null ? visa.allowedDays - used : null;
  return {
    employeeVisaId: visa.id,
    allowedDays: visa.allowedDays,
    usedDays: used,
    usedToDate,
    remainingDays: remaining,
    status: remaining === null ? "uncounted" : remaining < 0 ? "over" : remaining <= visa.stayWarnDays ? "low" : "ok",
  };
}

/** Day allowance on each of these people's visas, counting trips already planned. */
export async function visaUsageByVisa(db: AppDatabase, employeeIds: string[]): Promise<Map<string, VisaDayUsage>> {
  const [visas, trips] = await Promise.all([loadVisas(db, employeeIds), loadTripSpans(db, employeeIds)]);
  const counted = countedDays(trips);
  return new Map(visas.map((visa) => [visa.id, usageFor(visa, counted.get(visa.id))]));
}

export type DayCounter = {
  country: string;
  short: string;
  /** Running day number on the visa (KSA-5), or null when no visa covers the trip. */
  n: number | null;
  allowed: number | null;
  state: "ok" | "low" | "over" | "no_visa";
  tripId: string;
  isEntry: boolean;
  isExit: boolean;
  inTravel: boolean;
};

/**
 * For the status board: per person, per day, where they are and which day of their visa it is.
 * Counting starts from the visa's first trip, not from the visible range, so KSA-67 stays right
 * on a board that only shows this month.
 */
export async function dayCounters(
  db: AppDatabase,
  employeeIds: string[],
  from: string,
  to: string,
): Promise<Map<string, Map<string, DayCounter>>> {
  const result = new Map<string, Map<string, DayCounter>>();
  if (!employeeIds.length) return result;
  const [visas, trips, travelDays] = await Promise.all([
    loadVisas(db, employeeIds),
    loadTripSpans(db, employeeIds),
    db
      .select({ id: crewTrips.id, employeeId: crewTrips.employeeId, departOn: crewTrips.departOn, entryDate: crewTrips.entryDate })
      .from(crewTrips)
      .where(and(inArray(crewTrips.employeeId, employeeIds), lte(crewTrips.departOn, to), gte(crewTrips.entryDate, from))),
  ]);
  const visaById = new Map(visas.map((visa) => [visa.id, visa]));
  const counted = countedDays(trips);
  // Position of each counted day on its visa (1-based).
  const position = new Map<string, Map<string, number>>();
  for (const [visaId, days] of counted) {
    position.set(visaId, new Map([...days].sort().map((date, index) => [date, index + 1])));
  }

  for (const trip of trips) {
    if (trip.exitDate < from || trip.entryDate > to) continue;
    const perPerson = result.get(trip.employeeId) ?? new Map<string, DayCounter>();
    const visa = trip.employeeVisaId ? visaById.get(trip.employeeVisaId) : undefined;
    for (const date of daysBetween(trip.entryDate < from ? from : trip.entryDate, trip.exitDate > to ? to : trip.exitDate)) {
      const n = visa ? (position.get(visa.id)?.get(date) ?? null) : null;
      const allowed = visa?.allowedDays ?? null;
      const state: DayCounter["state"] = !visa
        ? "no_visa"
        : allowed !== null && n !== null && n > allowed
          ? "over"
          : allowed !== null && n !== null && allowed - n <= (visa.stayWarnDays ?? 0)
            ? "low"
            : "ok";
      perPerson.set(date, {
        country: trip.country,
        short: countryShort(trip.country),
        n,
        allowed,
        state,
        tripId: trip.id,
        isEntry: date === trip.entryDate,
        isExit: date === trip.exitDate,
        inTravel: false,
      });
    }
    result.set(trip.employeeId, perPerson);
  }

  // Days on the road before arriving: shown as TRAVEL, never counted.
  for (const row of travelDays) {
    const departOn = day(row.departOn);
    const entry = day(row.entryDate)!;
    if (!departOn || departOn >= entry) continue;
    const trip = trips.find((candidate) => candidate.id === row.id);
    const perPerson = result.get(row.employeeId) ?? new Map<string, DayCounter>();
    for (const date of daysBetween(departOn, addDaysOnly(entry, -1))) {
      if (date < from || date > to || perPerson.has(date)) continue;
      perPerson.set(date, {
        country: trip?.country ?? "",
        short: countryShort(trip?.country),
        n: null,
        allowed: null,
        state: "ok",
        tripId: row.id,
        isEntry: false,
        isExit: false,
        inTravel: true,
      });
    }
    result.set(row.employeeId, perPerson);
  }
  return result;
}

/* ------------------------------------------------------------------ */
/* Checking a trip against its visa                                    */
/* ------------------------------------------------------------------ */

export type TripCheckInput = {
  employeeId: string;
  employeeName: string;
  country: string;
  entryDate: string;
  exitDate: string;
  /** Use this visa instead of picking one. */
  employeeVisaId?: string | null;
  /** The trip being edited, so its own days aren't counted twice. */
  excludeTripId?: string | null;
};

/**
 * What would happen to the visa if this trip went ahead. Going past the allowance, travelling on
 * an expired visa or re-using a single-entry visa block the trip; getting close only warns.
 */
export async function checkTrip(db: AppDatabase, input: TripCheckInput): Promise<{ visaId: string | null; conflicts: Conflict[] }> {
  const conflicts: Conflict[] = [];
  const [visas, trips] = await Promise.all([loadVisas(db, [input.employeeId]), loadTripSpans(db, [input.employeeId])]);
  const label = countryShort(input.country) || input.country;
  const visa = input.employeeVisaId
    ? (visas.find((candidate) => candidate.id === input.employeeVisaId) ?? null)
    : pickVisa(visas, input.employeeId, input.country, input.entryDate);

  if (!visa) {
    conflicts.push({
      type: "visa",
      severity: "warning",
      message: `${input.employeeName} has no ${label} visa on record that is valid on ${formatDate(input.entryDate)}. Add it on their Visas tab so CrewFlow can count the days.`,
    });
    return { visaId: null, conflicts };
  }

  if (visa.issuedOn && visa.issuedOn > input.entryDate) {
    conflicts.push({
      type: "visa",
      severity: "error",
      message: `${input.employeeName}'s ${visa.visaTypeName} is only valid from ${formatDate(visa.issuedOn)}, after the trip starts.`,
    });
  }
  if (visa.expiresOn && visa.expiresOn < input.exitDate) {
    conflicts.push({
      type: "visa",
      severity: "error",
      message: `${input.employeeName}'s ${visa.visaTypeName} expires on ${formatDate(visa.expiresOn)}, before the trip ends (${formatDate(input.exitDate)}).`,
    });
  }

  const others = trips.filter((trip) => trip.id !== input.excludeTripId && trip.employeeVisaId === visa.id);
  if (visa.entries === "single" && others.length) {
    conflicts.push({
      type: "visa",
      severity: "error",
      message: `${input.employeeName}'s ${visa.visaTypeName} is single entry and was already used for a trip from ${formatDate(others[0].entryDate)}.`,
    });
  }

  if (visa.allowedDays !== null) {
    const days = countedDays(others).get(visa.id) ?? new Set<string>();
    for (const date of daysBetween(input.entryDate, input.exitDate)) days.add(date);
    const remaining = visa.allowedDays - days.size;
    if (remaining < 0) {
      conflicts.push({
        type: "visa",
        severity: "error",
        message: `This trip would take ${input.employeeName} to ${days.size} days in ${label} on a ${visa.allowedDays}-day ${visa.visaTypeName}, ${-remaining} day${remaining === -1 ? "" : "s"} over the limit.`,
      });
    } else if (remaining <= visa.stayWarnDays) {
      conflicts.push({
        type: "visa",
        severity: "warning",
        message: `After this trip ${input.employeeName} has only ${remaining} of ${visa.allowedDays} days left on their ${visa.visaTypeName}.`,
      });
    }
  }
  return { visaId: visa.id, conflicts };
}

/** The crew member's home country, from their branch. Null when the branch has no country set. */
async function homeCountry(db: AppDatabase, employeeId: string) {
  const [row] = await db
    .select({ name: employees.firstName, lastName: employees.lastName, country: branches.country })
    .from(employees)
    .leftJoin(branches, eq(branches.id, employees.branchId))
    .where(eq(employees.id, employeeId))
    .limit(1);
  return row ? { name: `${row.name} ${row.lastName}`, country: row.country } : null;
}

/** True when a job in `jobCountry` means travelling for someone based in `home`. Unknown home = no. */
export function isAbroad(home: string | null | undefined, jobCountry: string | null | undefined) {
  return Boolean(home && jobCountry && !sameCountry(home, jobCountry));
}

/**
 * Visa checks for a booking, used by the scheduling conflict engine. Only applies when the job is
 * in another country from the person's branch.
 */
/** Where a job is: the project's own country, else its venue's. */
const jobCountry = sql<string | null>`coalesce(nullif(${projects.country}, ''), nullif(${venues.country}, ''))`;

export async function visaConflictsForBooking(
  db: AppDatabase,
  input: { employeeId: string; projectId: string; startDate: string; endDate: string; excludeAssignmentId?: string },
): Promise<Conflict[]> {
  const [project] = await db
    .select({ country: jobCountry })
    .from(projects)
    .leftJoin(venues, eq(venues.id, projects.venueId))
    .where(eq(projects.id, input.projectId))
    .limit(1);
  const home = await homeCountry(db, input.employeeId);
  if (!project?.country || !home || !isAbroad(home.country, project.country)) return [];
  let excludeTripId: string | null = null;
  let employeeVisaId: string | null = null;
  if (input.excludeAssignmentId) {
    const [trip] = await db
      .select({ id: crewTrips.id, employeeVisaId: crewTrips.employeeVisaId, employeeId: crewTrips.employeeId })
      .from(crewTrips)
      .where(eq(crewTrips.assignmentId, input.excludeAssignmentId))
      .limit(1);
    if (trip && trip.employeeId === input.employeeId) {
      excludeTripId = trip.id;
      employeeVisaId = trip.employeeVisaId;
    }
  }
  const { conflicts } = await checkTrip(db, {
    employeeId: input.employeeId,
    employeeName: home.name,
    country: project.country,
    entryDate: input.startDate,
    exitDate: input.endDate,
    employeeVisaId,
    excludeTripId,
  });
  return conflicts;
}

/* ------------------------------------------------------------------ */
/* Trips that follow bookings                                          */
/* ------------------------------------------------------------------ */

/**
 * Keeps the automatic trip for a booking in step: creates it when someone is booked abroad, moves
 * it with the booking, and removes it when the booking is cancelled. Trips a person has edited
 * by hand are left alone.
 */
export async function syncTripForAssignment(db: AppDatabase, actorId: string | null, assignmentId: string) {
  const [booking] = await db
    .select({
      id: projectAssignments.id,
      employeeId: projectAssignments.employeeId,
      startDate: projectAssignments.startDate,
      endDate: projectAssignments.endDate,
      status: projectAssignments.status,
      projectCountry: jobCountry,
    })
    .from(projectAssignments)
    .innerJoin(projects, eq(projects.id, projectAssignments.projectId))
    .leftJoin(venues, eq(venues.id, projects.venueId))
    .where(eq(projectAssignments.id, assignmentId))
    .limit(1);
  if (!booking) return;
  const home = await homeCountry(db, booking.employeeId);
  const wanted = booking.status !== "cancelled" && isAbroad(home?.country, booking.projectCountry);
  const [existing] = await db.select().from(crewTrips).where(eq(crewTrips.assignmentId, assignmentId)).limit(1);

  if (!wanted) {
    if (existing?.autoManaged) await db.delete(crewTrips).where(eq(crewTrips.id, existing.id));
    return;
  }
  const country = countryName(booking.projectCountry)!;
  const entryDate = day(booking.startDate)!;
  const exitDate = day(booking.endDate)!;
  const visas = await loadVisas(db, [booking.employeeId]);

  if (existing) {
    if (!existing.autoManaged) return;
    const keepVisa =
      existing.employeeId === booking.employeeId &&
      visas.some((visa) => visa.id === existing.employeeVisaId && sameCountry(visa.country, country));
    await db
      .update(crewTrips)
      .set({
        employeeId: booking.employeeId,
        country,
        entryDate,
        exitDate,
        departOn: existing.departOn && day(existing.departOn)! <= entryDate ? existing.departOn : null,
        employeeVisaId: keepVisa ? existing.employeeVisaId : (pickVisa(visas, booking.employeeId, country, entryDate)?.id ?? null),
        updatedAt: new Date(),
      })
      .where(eq(crewTrips.id, existing.id));
    return;
  }
  await db.insert(crewTrips).values({
    employeeId: booking.employeeId,
    country,
    entryDate,
    exitDate,
    employeeVisaId: pickVisa(visas, booking.employeeId, country, entryDate)?.id ?? null,
    assignmentId,
    autoManaged: true,
    createdById: actorId,
  });
}

/** Re-syncs every booking on a project, e.g. after its country changes. */
export async function syncTripsForProject(db: AppDatabase, actorId: string | null, projectId: string) {
  const rows = await db.select({ id: projectAssignments.id }).from(projectAssignments).where(eq(projectAssignments.projectId, projectId));
  for (const row of rows) await syncTripForAssignment(db, actorId, row.id);
}

/** Re-syncs a person's bookings, e.g. after they move to a branch in another country. */
export async function syncTripsForEmployee(db: AppDatabase, actorId: string | null, employeeId: string) {
  const rows = await db.select({ id: projectAssignments.id }).from(projectAssignments).where(eq(projectAssignments.employeeId, employeeId));
  for (const row of rows) await syncTripForAssignment(db, actorId, row.id);
}

/* ------------------------------------------------------------------ */
/* Travel page                                                         */
/* ------------------------------------------------------------------ */

async function tripRows(db: AppDatabase, where: SQL | undefined): Promise<TripRow[]> {
  const rows = await db
    .select({
      trip: crewTrips,
      employeeName: employees.firstName,
      employeeLastName: employees.lastName,
      employeeColor: employees.avatarColor,
      departmentName: departments.name,
      branchName: branches.name,
      visaTypeName: visaTypes.name,
      projectId: projects.id,
      projectName: projects.name,
    })
    .from(crewTrips)
    .innerJoin(employees, eq(employees.id, crewTrips.employeeId))
    .innerJoin(departments, eq(departments.id, employees.departmentId))
    .leftJoin(branches, eq(branches.id, employees.branchId))
    .leftJoin(employeeVisas, eq(employeeVisas.id, crewTrips.employeeVisaId))
    .leftJoin(visaTypes, eq(visaTypes.id, employeeVisas.visaTypeId))
    .leftJoin(projectAssignments, eq(projectAssignments.id, crewTrips.assignmentId))
    .leftJoin(projects, eq(projects.id, projectAssignments.projectId))
    .where(where)
    .orderBy(asc(crewTrips.entryDate), asc(employees.firstName));
  const usage = await visaUsageByVisa(db, [...new Set(rows.map((row) => row.trip.employeeId))]);
  return rows.map(({ trip, ...row }) => {
    const visaUsage = trip.employeeVisaId ? usage.get(trip.employeeVisaId) : undefined;
    return {
      id: trip.id,
      employeeId: trip.employeeId,
      employeeName: `${row.employeeName} ${row.employeeLastName}`,
      employeeColor: row.employeeColor,
      departmentName: row.departmentName,
      branchName: row.branchName,
      country: trip.country,
      countryShort: countryShort(trip.country),
      departOn: day(trip.departOn),
      entryDate: day(trip.entryDate)!,
      exitDate: day(trip.exitDate)!,
      days: daysInclusive(day(trip.entryDate)!, day(trip.exitDate)!),
      employeeVisaId: trip.employeeVisaId,
      visaTypeName: row.visaTypeName,
      usage: visaUsage ?? null,
      assignmentId: trip.assignmentId,
      projectId: row.projectId,
      projectName: row.projectName,
      autoManaged: trip.autoManaged,
      overrideReason: trip.overrideReason,
      notes: trip.notes,
    };
  });
}

export async function listTrips(
  db: AppDatabase,
  user: AuthUser,
  filters: { from?: string; to?: string; employeeId?: string; country?: string },
): Promise<TripRow[]> {
  const conditions: SQL[] = [];
  const scope = crewScopeCondition(user);
  if (scope) conditions.push(scope);
  if (filters.employeeId) conditions.push(eq(crewTrips.employeeId, filters.employeeId));
  if (filters.from) conditions.push(gte(crewTrips.exitDate, filters.from));
  if (filters.to) conditions.push(lte(crewTrips.entryDate, filters.to));
  const rows = await tripRows(db, conditions.length ? and(...conditions) : undefined);
  return filters.country ? rows.filter((row) => sameCountry(row.country, filters.country)) : rows;
}

/** Arrivals and departures coming up, and visas running out of days, for the crew in scope. */
export async function travelAlerts(db: AppDatabase, user: AuthUser, days = 14) {
  const today = todayDateOnly();
  const until = addDaysOnly(today, days);
  const conditions: SQL[] = [
    or(and(gte(crewTrips.entryDate, today), lte(crewTrips.entryDate, until)), and(gte(crewTrips.exitDate, today), lte(crewTrips.exitDate, until)))!,
  ];
  const scope = crewScopeCondition(user);
  if (scope) conditions.push(scope);
  const trips = await tripRows(db, and(...conditions));
  const movements = trips
    .flatMap((trip) => [
      ...(trip.entryDate >= today && trip.entryDate <= until ? [{ kind: "entry" as const, date: trip.entryDate, trip }] : []),
      ...(trip.exitDate >= today && trip.exitDate <= until ? [{ kind: "exit" as const, date: trip.exitDate, trip }] : []),
    ])
    .sort((a, b) => a.date.localeCompare(b.date));

  // Visas close to (or past) their day allowance, counting trips already planned.
  const scopeIds = await db
    .select({ id: employees.id })
    .from(employees)
    .where(and(ne(employees.status, "inactive"), ...(scope ? [scope] : [])));
  const usage = await visaUsageByVisa(db, scopeIds.map((row) => row.id));
  const lowIds = [...usage.values()].filter((item) => item.status === "low" || item.status === "over").map((item) => item.employeeVisaId);
  const low = lowIds.length
    ? await db
        .select({
          id: employeeVisas.id,
          employeeId: employeeVisas.employeeId,
          firstName: employees.firstName,
          lastName: employees.lastName,
          color: employees.avatarColor,
          visaTypeName: visaTypes.name,
          country: visaTypes.country,
        })
        .from(employeeVisas)
        .innerJoin(employees, eq(employees.id, employeeVisas.employeeId))
        .innerJoin(visaTypes, eq(visaTypes.id, employeeVisas.visaTypeId))
        .where(inArray(employeeVisas.id, lowIds))
    : [];
  return {
    movements: movements.map(({ kind, date, trip }) => ({ kind, date, ...trip })),
    lowVisas: low
      .map((row) => ({
        employeeVisaId: row.id,
        employeeId: row.employeeId,
        employeeName: `${row.firstName} ${row.lastName}`,
        employeeColor: row.color,
        visaTypeName: row.visaTypeName,
        countryShort: countryShort(row.country),
        usage: usage.get(row.id)!,
      }))
      .sort((a, b) => (a.usage.remainingDays ?? 0) - (b.usage.remainingDays ?? 0)),
  };
}

export type TripInput = {
  employeeId: string;
  country: string;
  departOn?: string | null;
  entryDate: string;
  exitDate: string;
  employeeVisaId?: string | null;
  notes?: string | null;
  overrideConflicts?: boolean;
  overrideReason?: string | null;
};

function assertTripDates(input: { departOn?: string | null; entryDate: string; exitDate: string }) {
  if (input.entryDate > input.exitDate) throw new ValidationError("The departure from the country can't be before the arrival.");
  if (input.departOn && input.departOn > input.entryDate) throw new ValidationError("The travel day must be on or before the arrival day.");
}

/** Visa problems block the trip unless the person may override and says why. */
function resolveOverride(user: AuthUser, conflicts: Conflict[], input: Pick<TripInput, "overrideConflicts" | "overrideReason">) {
  if (!conflicts.some((conflict) => conflict.severity === "error")) return null;
  if (!input.overrideConflicts) {
    throw new ConflictError("This trip breaks the visa's rules.", { conflicts });
  }
  if (!user.permissions.includes("assignments.override_conflicts")) {
    throw new ForbiddenError("You are not allowed to override visa limits.");
  }
  if (!input.overrideReason || input.overrideReason.trim().length < 10) {
    throw new ValidationError("Explain the override in at least 10 characters.");
  }
  return input.overrideReason.trim();
}

async function assertVisaBelongs(db: AppDatabase, employeeId: string, employeeVisaId: string | null | undefined) {
  if (!employeeVisaId) return;
  const [row] = await db
    .select({ id: employeeVisas.id })
    .from(employeeVisas)
    .where(and(eq(employeeVisas.id, employeeVisaId), eq(employeeVisas.employeeId, employeeId)))
    .limit(1);
  if (!row) throw new ValidationError("That visa doesn't belong to this crew member.");
}

export async function previewTrip(db: AppDatabase, user: AuthUser, input: TripInput & { excludeTripId?: string | null }) {
  await assertCrewAccess(db, user, input.employeeId);
  const home = await homeCountry(db, input.employeeId);
  return checkTrip(db, {
    employeeId: input.employeeId,
    employeeName: home?.name ?? "This crew member",
    country: input.country,
    entryDate: input.entryDate,
    exitDate: input.exitDate,
    employeeVisaId: input.employeeVisaId,
    excludeTripId: input.excludeTripId,
  });
}

export async function createTrip(db: AppDatabase, user: AuthUser, input: TripInput, meta: RequestMeta = {}) {
  await assertCrewAccess(db, user, input.employeeId);
  assertTripDates(input);
  await assertVisaBelongs(db, input.employeeId, input.employeeVisaId);
  const { visaId, conflicts } = await previewTrip(db, user, input);
  const overrideReason = resolveOverride(user, conflicts, input);
  const country = countryName(input.country)!;
  const [row] = await db
    .insert(crewTrips)
    .values({
      employeeId: input.employeeId,
      country,
      departOn: input.departOn ?? null,
      entryDate: input.entryDate,
      exitDate: input.exitDate,
      employeeVisaId: input.employeeVisaId ?? visaId,
      notes: input.notes ?? null,
      overrideReason,
      autoManaged: false,
      createdById: user.id,
    })
    .returning();
  await writeAudit(db, {
    actorId: user.id,
    action: "trip.created",
    entityType: "employee",
    entityId: input.employeeId,
    summary: `Added a ${countryShort(country)} trip (${formatDate(input.entryDate)} – ${formatDate(input.exitDate)}).${overrideReason ? " Visa limit overridden." : ""}`,
    after: row,
    ...meta,
  });
  return { id: row.id, conflicts };
}

export async function updateTrip(db: AppDatabase, user: AuthUser, id: string, patch: Partial<TripInput>, meta: RequestMeta = {}) {
  const [current] = await db.select().from(crewTrips).where(eq(crewTrips.id, id)).limit(1);
  if (!current) throw new NotFoundError("Trip not found.");
  await assertCrewAccess(db, user, current.employeeId);
  const next = {
    employeeId: current.employeeId,
    country: patch.country ?? current.country,
    departOn: patch.departOn !== undefined ? patch.departOn : day(current.departOn),
    entryDate: patch.entryDate ?? day(current.entryDate)!,
    exitDate: patch.exitDate ?? day(current.exitDate)!,
    employeeVisaId: patch.employeeVisaId !== undefined ? patch.employeeVisaId : current.employeeVisaId,
  };
  assertTripDates(next);
  await assertVisaBelongs(db, next.employeeId, next.employeeVisaId);
  // A country change needs a visa for the new country, so pick again unless one was chosen.
  const repick = patch.country !== undefined && !sameCountry(patch.country, current.country) && patch.employeeVisaId === undefined;
  const { visaId, conflicts } = await previewTrip(db, user, {
    ...next,
    employeeVisaId: repick ? null : next.employeeVisaId,
    excludeTripId: id,
  });
  const overrideReason = resolveOverride(user, conflicts, patch);
  const [row] = await db
    .update(crewTrips)
    .set({
      country: countryName(next.country)!,
      departOn: next.departOn,
      entryDate: next.entryDate,
      exitDate: next.exitDate,
      employeeVisaId: repick || !next.employeeVisaId ? visaId : next.employeeVisaId,
      notes: patch.notes !== undefined ? patch.notes : current.notes,
      overrideReason: overrideReason ?? (conflicts.some((c) => c.severity === "error") ? current.overrideReason : null),
      // Once someone edits a trip by hand it stops following its booking.
      autoManaged: false,
      updatedAt: new Date(),
    })
    .where(eq(crewTrips.id, id))
    .returning();
  await writeAudit(db, {
    actorId: user.id,
    action: "trip.updated",
    entityType: "employee",
    entityId: current.employeeId,
    summary: `Changed a ${countryShort(row.country)} trip to ${formatDate(next.entryDate)} – ${formatDate(next.exitDate)}.${overrideReason ? " Visa limit overridden." : ""}`,
    before: current,
    after: row,
    ...meta,
  });
  return { id, conflicts };
}

export async function deleteTrip(db: AppDatabase, user: AuthUser, id: string, meta: RequestMeta = {}) {
  const [current] = await db.select().from(crewTrips).where(eq(crewTrips.id, id)).limit(1);
  if (!current) throw new NotFoundError("Trip not found.");
  await assertCrewAccess(db, user, current.employeeId);
  if (current.assignmentId && current.autoManaged) {
    throw new ConflictError("This trip follows a booking. Change or cancel the booking, or edit the trip's dates instead.");
  }
  await db.delete(crewTrips).where(eq(crewTrips.id, id));
  await writeAudit(db, {
    actorId: user.id,
    action: "trip.deleted",
    entityType: "employee",
    entityId: current.employeeId,
    summary: `Removed a ${countryShort(current.country)} trip (${formatDate(current.entryDate)} – ${formatDate(current.exitDate)}).`,
    before: current,
    ...meta,
  });
  return { ok: true };
}
