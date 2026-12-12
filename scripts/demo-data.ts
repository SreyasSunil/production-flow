import "dotenv/config";
import { and, asc, eq, sql } from "drizzle-orm";
import { createStandaloneDb, type AppDatabase } from "../src/server/db/client";
import * as s from "../src/server/db/schema";
import type { AuthUser } from "../src/lib/auth";
import { PERMISSIONS, ROLE_KEYS } from "../src/lib/permissions";
import { createDepartment, createDesignation } from "../src/server/services/admin";
import { createVisaType, listLevels, updateBranch } from "../src/server/services/crew-setup";
import { createAvailability, createEmployee } from "../src/server/services/employees";
import { createVisa } from "../src/server/services/visas";
import { createProject } from "../src/server/services/projects";
import { createAssignment } from "../src/server/services/assignments";
import { setBoardCells } from "../src/server/services/board";
import { addDaysOnly, isWeekendDay } from "../src/lib/dates";
import { assertSeedAllowed } from "./env-guard";

/*
 * Adds sample crew, projects, visas and bookings to an existing workspace so the status board,
 * travel and visa counters have something realistic to show. It goes through the normal services,
 * so bookings are checked for clashes and visa days exactly as they would be in the app.
 *
 * Every sample person has an @demo.crewflow.test email, which is also how the script knows it has
 * already run. Refuses to run on Live.
 */

const DEMO_DOMAIN = "demo.crewflow.test";

const DEPARTMENTS = [
  { name: "Audio", code: "AUD", color: "#f97316", lead: "Audio Engineer", crew: "Audio Technician" },
  { name: "Video", code: "VID", color: "#6366f1", lead: "Video Engineer", crew: "LED Technician" },
  { name: "Lighting", code: "LGT", color: "#eab308", lead: "Lighting Programmer", crew: "Lighting Technician" },
  { name: "IT", code: "IT", color: "#0ea5e9", lead: "Network Engineer", crew: "IT Technician" },
  { name: "Automation", code: "AUT", color: "#14b8a6", lead: "Automation Engineer", crew: "Automation Operator" },
] as const;
type DeptName = (typeof DEPARTMENTS)[number]["name"];

const COLORS = ["#6366f1", "#0ea5e9", "#f97316", "#16a34a", "#e11d48", "#8b5cf6", "#14b8a6", "#d97706", "#2563eb", "#db2777"];

// [first, last, nationality]
const STAFF: Array<[string, string, string]> = [
  ["Arjun", "Pillai", "Indian"], ["Fatima", "Al Mansoori", "Emirati"], ["Ravi", "Sharma", "Indian"], ["Joseph", "Mathew", "Indian"], ["Hassan", "Qureshi", "Pakistani"],
  ["Nikhil", "Menon", "Indian"], ["Sara", "Haddad", "Lebanese"], ["Vikram", "Rao", "Indian"], ["Ahmed", "Fawzy", "Egyptian"], ["Liam", "Carter", "British"],
  ["Rahul", "Nair", "Indian"], ["Mohammed", "Saleh", "Jordanian"], ["Anil", "Kumar", "Indian"], ["Grace", "Fernandes", "Indian"], ["Tariq", "Aziz", "Pakistani"],
  ["Deepak", "Varma", "Indian"], ["Karim", "Nassar", "Lebanese"], ["Suresh", "Babu", "Indian"], ["Omar", "Farouk", "Egyptian"], ["Daniel", "Reyes", "Filipino"],
  ["Imran", "Shaikh", "Indian"], ["Yusuf", "Demir", "Turkish"], ["Manoj", "Krishnan", "Indian"], ["Bilal", "Hussain", "Pakistani"], ["Mark", "Santos", "Filipino"],
];
const MISSION: Array<[string, string, string]> = [
  ["Ramesh", "Thapa", "Nepali"], ["Sunil", "Gurung", "Nepali"], ["Kamal", "Perera", "Sri Lankan"], ["Jomar", "Dela Cruz", "Filipino"], ["Asif", "Khan", "Pakistani"],
  ["Prakash", "Shrestha", "Nepali"], ["Nuwan", "Silva", "Sri Lankan"], ["Reza", "Ahmadi", "Iranian"], ["Arvin", "Bautista", "Filipino"], ["Sajid", "Ali", "Bangladeshi"],
];
const FREELANCERS: Array<[string, string, string]> = [
  ["Chris", "Morgan", "British"], ["Elena", "Petrova", "Russian"], ["Marco", "Bianchi", "Italian"], ["Sam", "O'Neill", "Irish"],
  ["Hugo", "Laurent", "French"], ["Aditya", "Joshi", "Indian"], ["Nadia", "Karam", "Lebanese"], ["Tom", "Becker", "German"],
];

type ProjectSpec = {
  name: string;
  boardCode: string;
  country: string;
  start: string;
  end: string;
  color: string;
  status: "confirmed" | "in_production";
  /** Head-count wanted per department; abroad jobs only take people with a visa for that country. */
  crew: Partial<Record<DeptName, number>>;
  /** Long jobs keep their crew for the whole run; short ones rotate whoever is free. */
  long?: boolean;
};

const PROJECTS: ProjectSpec[] = [
  { name: "Riyadh Season Boulevard", boardCode: "RSEASON", country: "Saudi Arabia", start: "2026-11-28", end: "2027-01-20", color: "#7c3aed", status: "in_production", long: true, crew: { Audio: 2, Video: 2, Lighting: 2, Automation: 1 } },
  { name: "Winter Festival Village", boardCode: "WINTERFEST", country: "United Arab Emirates", start: "2026-12-01", end: "2027-01-31", color: "#0ea5e9", status: "in_production", long: true, crew: { Audio: 1, Lighting: 2, IT: 1, Video: 1 } },
  { name: "City Sports Arena Fit-out", boardCode: "ARENA", country: "United Arab Emirates", start: "2026-11-20", end: "2027-01-10", color: "#16a34a", status: "in_production", long: true, crew: { IT: 2, Automation: 2 } },
  { name: "Product Launch Keynote", boardCode: "LAUNCH", country: "United Arab Emirates", start: "2026-12-05", end: "2026-12-07", color: "#e11d48", status: "confirmed", crew: { Audio: 2, Video: 2, Lighting: 1, IT: 1 } },
  { name: "Corporate Awards Night", boardCode: "AWARDS", country: "United Arab Emirates", start: "2026-12-10", end: "2026-12-11", color: "#d97706", status: "confirmed", crew: { Audio: 2, Video: 1, Lighting: 2 } },
  { name: "Tech Summit Dubai", boardCode: "TECHSUM", country: "United Arab Emirates", start: "2026-12-14", end: "2026-12-17", color: "#2563eb", status: "confirmed", crew: { Audio: 2, Video: 2, IT: 2, Lighting: 1 } },
  { name: "National Day Parade", boardCode: "NATDAY", country: "Qatar", start: "2026-12-15", end: "2026-12-19", color: "#9f1239", status: "confirmed", crew: { Audio: 1, Video: 1, Lighting: 2, Automation: 1 } },
  { name: "Mall Christmas Activation", boardCode: "XMAS", country: "United Arab Emirates", start: "2026-12-18", end: "2026-12-25", color: "#15803d", status: "confirmed", crew: { Audio: 1, Lighting: 2, Video: 1 } },
  { name: "Hotel Opening Gala", boardCode: "GALA", country: "United Arab Emirates", start: "2026-12-20", end: "2026-12-22", color: "#a16207", status: "confirmed", crew: { Audio: 2, Lighting: 2, Video: 1 } },
  { name: "Desert Music Festival", boardCode: "DMF", country: "United Arab Emirates", start: "2026-12-26", end: "2026-12-29", color: "#ea580c", status: "confirmed", crew: { Audio: 2, Lighting: 2, Video: 1, Automation: 1 } },
  { name: "New Year's Eve Countdown", boardCode: "NYE", country: "United Arab Emirates", start: "2026-12-29", end: "2027-01-01", color: "#db2777", status: "confirmed", crew: { Audio: 2, Video: 2, Lighting: 2, IT: 1, Automation: 1 } },
];

// The board's typed codes (WH / OFF) are filled for staff over this window, around their bookings.
const BOARD_FROM = "2026-12-01";
const BOARD_TO = "2027-01-15";

function slug(value: string) {
  return value.toLowerCase().replace(/[^a-z]+/g, ".").replace(/^\.|\.$/g, "");
}

function overlaps(aStart: string, aEnd: string, bStart: string, bEnd: string) {
  return aStart <= bEnd && bStart <= aEnd;
}

async function actingAdmin(db: AppDatabase): Promise<AuthUser> {
  const [admin] = await db
    .select({ id: s.users.id, email: s.users.email, name: s.users.name, roleId: s.roles.id, roleName: s.roles.name })
    .from(s.users)
    .innerJoin(s.roles, eq(s.roles.id, s.users.roleId))
    .where(and(eq(s.roles.key, ROLE_KEYS.SUPER_ADMIN), eq(s.users.isActive, true)))
    .orderBy(asc(s.users.createdAt))
    .limit(1);
  if (!admin) throw new Error("No active Super Admin found. Finish first-run setup before adding sample data.");
  return {
    ...admin,
    roleKey: ROLE_KEYS.SUPER_ADMIN,
    permissions: PERMISSIONS.map((permission) => permission.key),
    employeeId: null,
    employeeName: null,
    designationName: null,
    avatarColor: "#6366f1",
    isGlobal: true,
    mustChangePassword: false,
    crewScope: { departmentIds: null, branchIds: null },
  };
}

async function main() {
  assertSeedAllowed("demo");
  const { db, close } = await createStandaloneDb();
  try {
    const [already] = await db
      .select({ id: s.employees.id })
      .from(s.employees)
      .where(sql`${s.employees.email} like ${"%@" + DEMO_DOMAIN}`)
      .limit(1);
    if (already) {
      console.log("[demo] Sample data is already in this workspace. Nothing added.");
      return;
    }
    const admin = await actingAdmin(db);
    console.log(`[demo] Adding sample data as ${admin.name}.`);

    /* Branch: crew are based in the UAE, so jobs in KSA and Qatar count as travel. */
    const [branch] = await db.select().from(s.branches).where(eq(s.branches.isActive, true)).orderBy(asc(s.branches.createdAt)).limit(1);
    if (!branch) throw new Error("No active branch. Add one in Administration → Crew setup first.");
    if (!branch.country) {
      await updateBranch(db, admin, branch.id, { country: "United Arab Emirates" });
      console.log(`[demo] Set ${branch.name}'s country to United Arab Emirates (needed for travel and visa days).`);
    }

    /* Departments and job titles. */
    const levels = await listLevels(db);
    const levelId = (name: string) => levels.find((level) => level.name.toLowerCase() === name.toLowerCase())?.id ?? levels.at(-1)?.id ?? null;
    const titles = new Map<DeptName, { departmentId: string; lead: string; crew: string }>();
    for (const dept of DEPARTMENTS) {
      const [found] = await db.select({ id: s.departments.id }).from(s.departments).where(sql`lower(${s.departments.name}) = ${dept.name.toLowerCase()}`).limit(1);
      const departmentId = found?.id ?? (await createDepartment(db, admin, { name: dept.name, code: dept.code, color: dept.color })).id;
      const ensureTitle = async (name: string, level: string) => {
        const [existing] = await db
          .select({ id: s.designations.id })
          .from(s.designations)
          .where(and(eq(s.designations.name, name), eq(s.designations.departmentId, departmentId)))
          .limit(1);
        if (existing) return existing.id;
        const created = await createDesignation(db, admin, { name, category: "technical", color: dept.color, departmentId, levelId: levelId(level) });
        return created.id;
      };
      titles.set(dept.name, { departmentId, lead: await ensureTitle(dept.lead, "Supervisor"), crew: await ensureTitle(dept.crew, "Crew") });
    }

    /* Visa types. */
    const ensureVisaType = async (input: Parameters<typeof createVisaType>[2]) => {
      const [existing] = await db.select({ id: s.visaTypes.id }).from(s.visaTypes).where(eq(s.visaTypes.name, input.name)).limit(1);
      return existing?.id ?? (await createVisaType(db, admin, input)).id;
    };
    const ksaVisa = await ensureVisaType({ name: "KSA work visit", country: "Saudi Arabia", validityDays: 365, entries: "multiple", alertDays: 30, allowedDays: 90, stayWarnDays: 10 });
    const qatarVisa = await ensureVisaType({ name: "Qatar business visa", country: "Qatar", validityDays: 180, entries: "multiple", alertDays: 21, allowedDays: 60, stayWarnDays: 7 });
    const missionVisa = await ensureVisaType({ name: "UAE mission visa", country: "United Arab Emirates", validityDays: 90, entries: "single", alertDays: 14 });

    /* Crew: 25 staff (5 per department), 10 on mission visas, 8 freelancers. */
    type Person = { id: string; name: string; dept: DeptName; designationId: string; type: "staff" | "mission_visa" | "freelancer"; visas: Set<string>; bookings: Array<[string, string]> };
    const people: Person[] = [];
    let colorIndex = 0;
    const addPerson = async ([first, last, nationality]: [string, string, string], dept: DeptName, type: Person["type"], lead: boolean) => {
      const title = titles.get(dept)!;
      const designationId = lead ? title.lead : title.crew;
      const created = await createEmployee(db, admin, {
        firstName: first,
        lastName: last,
        email: `${slug(first)}.${slug(last)}@${DEMO_DOMAIN}`,
        departmentId: title.departmentId,
        designationId,
        branchId: branch.id,
        crewType: type,
        employmentType: type === "freelancer" ? "freelance" : type === "mission_visa" ? "contract" : "full_time",
        nationality,
        timezone: "Asia/Dubai",
        avatarColor: COLORS[colorIndex++ % COLORS.length],
      });
      const person: Person = { id: created.id, name: `${first} ${last}`, dept, designationId, type, visas: new Set(), bookings: [] };
      people.push(person);
      return person;
    };
    const deptNames = DEPARTMENTS.map((dept) => dept.name);
    for (const [index, name] of STAFF.entries()) await addPerson(name, deptNames[Math.floor(index / 5)], "staff", index % 5 === 0);
    for (const [index, name] of MISSION.entries()) await addPerson(name, deptNames[index % 5], "mission_visa", false);
    for (const [index, name] of FREELANCERS.entries()) await addPerson(name, deptNames[index % 5], "freelancer", index < 2);

    /* Visas: mission visas for the mission crew; KSA and Qatar visas for staff and freelancers who travel. */
    // The first one was issued in September, so it expires this month and shows in the visa alerts.
    for (const [index, person] of people.filter((p) => p.type === "mission_visa").entries()) {
      await createVisa(db, admin, person.id, { visaTypeId: missionVisa, issuedOn: index === 0 ? "2026-09-25" : "2026-11-25" });
    }
    const travellers = people.filter((p) => p.type !== "mission_visa");
    for (const [index, person] of travellers.entries()) {
      if (index % 3 !== 2) {
        // A few have already spent time in KSA this year, so their counters start higher.
        await createVisa(db, admin, person.id, { visaTypeId: ksaVisa, issuedOn: index % 4 === 0 ? "2026-06-01" : "2026-10-01" });
        person.visas.add("Saudi Arabia");
      }
      if (index % 2 === 1) {
        await createVisa(db, admin, person.id, { visaTypeId: qatarVisa, issuedOn: "2026-11-01" });
        person.visas.add("Qatar");
      }
    }

    /* Projects and bookings. Long jobs first so they get a steady crew. */
    let booked = 0;
    let skipped = 0;
    const order = [...PROJECTS].sort((a, b) => Number(Boolean(b.long)) - Number(Boolean(a.long)));
    for (const spec of order) {
      const project = await createProject(db, admin, {
        name: spec.name,
        boardCode: spec.boardCode,
        country: spec.country,
        startDate: spec.start,
        endDate: spec.end,
        status: spec.status,
        priority: spec.long ? "high" : "medium",
        projectType: "corporate",
        color: spec.color,
        timezone: spec.country === "Saudi Arabia" ? "Asia/Riyadh" : spec.country === "Qatar" ? "Asia/Qatar" : "Asia/Dubai",
      });
      const abroad = spec.country !== "United Arab Emirates";
      for (const [dept, count] of Object.entries(spec.crew) as Array<[DeptName, number]>) {
        // Long jobs take staff; short ones mix in mission crew and freelancers.
        const pool = people
          .filter((p) => p.dept === dept && (!abroad || p.visas.has(spec.country)) && !(abroad && p.type === "mission_visa"))
          .filter((p) => (spec.long ? p.type === "staff" : true))
          .filter((p) => p.bookings.every(([start, end]) => !overlaps(start, end, spec.start, spec.end)))
          .sort((a, b) => a.bookings.length - b.bookings.length);
        for (const person of pool.slice(0, count)) {
          try {
            await createAssignment(db, admin, {
              projectId: project.id,
              employeeId: person.id,
              designationId: person.designationId,
              startDate: spec.start,
              endDate: spec.end,
              status: "confirmed",
              reason: "Sample data",
            });
            person.bookings.push([spec.start, spec.end]);
            booked += 1;
          } catch (error) {
            skipped += 1;
            console.log(`[demo] Skipped ${person.name} on ${spec.boardCode}: ${(error as Error).message}`);
          }
        }
      }
    }

    /* Some approved leave. */
    // Each block goes to the first staff member who is free for the whole of it.
    const leaveRanges: Array<[string, string, string]> = [
      ["2026-12-21", "2026-12-31", "Annual leave"],
      ["2027-01-03", "2027-01-12", "Family visit"],
      ["2026-12-08", "2026-12-10", "Medical appointment"],
      ["2026-12-12", "2026-12-16", "Annual leave"],
    ];
    const onLeave: Person[] = [];
    for (const [start, end, reason] of leaveRanges) {
      const person = people.find(
        (p) => p.type === "staff" && !onLeave.includes(p) && p.bookings.every(([s0, e0]) => !overlaps(s0, e0, start, end)),
      );
      if (!person) continue;
      await createAvailability(db, admin, { employeeId: person.id, startDate: start, endDate: end, type: "leave", status: "approved", reason });
      person.bookings.push([start, end]);
      onLeave.push(person);
    }

    /* Typed board codes for staff on days with nothing else: WH on weekdays, OFF at the weekend. */
    const legends = await db.select({ id: s.crewLegends.id, code: s.crewLegends.code }).from(s.crewLegends);
    const wh = legends.find((legend) => legend.code === "WH")?.id;
    const off = legends.find((legend) => legend.code === "OFF")?.id;
    let typed = 0;
    if (wh && off) {
      for (const person of people.filter((p) => p.type === "staff")) {
        let runStart: string | null = null;
        let runCode: string | null = null;
        const flush = async (endDay: string) => {
          if (runStart && runCode) {
            await setBoardCells(db, admin, { employeeIds: [person.id], startDate: runStart, endDate: endDay, legendId: runCode });
            typed += 1;
          }
          runStart = null;
          runCode = null;
        };
        for (let day = BOARD_FROM; day <= BOARD_TO; day = addDaysOnly(day, 1)) {
          const busy = person.bookings.some(([start, end]) => day >= start && day <= end);
          const code = busy ? null : isWeekendDay(day) ? off : wh;
          if (code !== runCode) {
            await flush(addDaysOnly(day, -1));
            if (code) {
              runStart = day;
              runCode = code;
            }
          }
        }
        await flush(BOARD_TO);
      }
    }

    const counts = {
      staff: people.filter((p) => p.type === "staff").length,
      mission: people.filter((p) => p.type === "mission_visa").length,
      freelancers: people.filter((p) => p.type === "freelancer").length,
    };
    console.log(
      `[demo] Added ${counts.staff} staff, ${counts.mission} mission-visa crew and ${counts.freelancers} freelancers, ` +
        `${PROJECTS.length} projects, ${booked} bookings (${skipped} skipped), ${onLeave.length} leave blocks and ${typed} typed WH/OFF runs.`,
    );
  } finally {
    await close();
  }
}

main().catch((error) => {
  console.error("[demo] Failed:", error);
  process.exit(1);
});
