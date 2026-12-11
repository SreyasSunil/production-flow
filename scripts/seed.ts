import "dotenv/config";
import { randomBytes } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { createStandaloneDb } from "../src/server/db/client";
import * as s from "../src/server/db/schema";
import { hashPassword } from "../src/lib/password";
import { DEFAULT_ROLES, ROLE_KEYS } from "../src/lib/permissions";
import { syncRoles } from "../src/server/roles-sync";
import { assertSeedAllowed } from "./env-guard";

/**
 * Creates the production-team workspace shell only.
 *
 * Deliberately contains NO projects, NO people and NO assignments. The role
 * taxonomy (Project Manager, Production Manager, Production Coordinator,
 * Project Coordinator) is ready so the team can be entered by hand from the
 * Team page, then scheduled on the calendar.
 */
// Sample data is for Local and Demo only. Live creates its first admin through the /setup page.
assertSeedAllowed("seed");

// Credentials come from the environment so no password lives in the repository.
// If SEED_ADMIN_PASSWORD isn't set, a random one is generated and printed once.
const ADMIN_EMAIL = (process.env.SEED_ADMIN_EMAIL || "admin@example.com").trim().toLowerCase();
const PASSWORD_FROM_ENV = Boolean(process.env.SEED_ADMIN_PASSWORD?.trim());
const ADMIN_PASSWORD = PASSWORD_FROM_ENV
  ? process.env.SEED_ADMIN_PASSWORD!.trim()
  : `${randomBytes(9).toString("base64url")}7a`;
const COMPANY_NAME = process.env.SEED_COMPANY_NAME?.trim() || "CrewFlow Demo";

async function truncateAll(db: Awaited<ReturnType<typeof createStandaloneDb>>["db"]) {
  await db.execute(sql`
    TRUNCATE TABLE
      assignment_change_events, audit_logs, notifications, saved_calendar_views,
      employee_availability, employee_documents, employee_assets, project_assignments, project_staffing_requirements,
      project_milestones, projects, sessions, users, employee_skills, employees,
      designations, departments, skills, role_permissions, permissions, roles,
      clients, venues, settings
    RESTART IDENTITY CASCADE
  `);
}

async function main() {
  const { db, close } = await createStandaloneDb();

  const existing = await db.select({ id: s.users.id }).from(s.users).limit(1);
  if (existing.length > 0 && !process.argv.includes("--force")) {
    console.log("[seed] Workspace already exists. Use `npm run db:reset` to clear it and start fresh.");
    await close();
    return;
  }
  if (process.argv.includes("--force")) {
    console.log("[seed] Clearing existing data…");
    await truncateAll(db);
  }

  /* --------------------- Roles & permissions ---------------------- */

  await syncRoles(db);
  const [superAdminRole] = await db
    .select({ id: s.roles.id })
    .from(s.roles)
    .where(eq(s.roles.key, ROLE_KEYS.SUPER_ADMIN))
    .limit(1);

  /* -------------------------- Departments -------------------------- */

  const departmentSeed = [
    { name: "Management", code: "MGT", color: "#4f46e5" },
    { name: "Production", code: "PRD", color: "#0ea5e9" },
  ];
  for (const dept of departmentSeed) {
    await db.insert(s.departments).values({ name: dept.name, code: dept.code, color: dept.color });
  }

  /* ------------------------- Designations -------------------------- */

  const designationSeed = [
    {
      name: "Project Manager",
      category: "management" as const,
      color: "#4f46e5",
      managerial: true,
    },
    {
      name: "Production Manager",
      category: "production" as const,
      color: "#0ea5e9",
      managerial: true,
    },
    {
      name: "Production Coordinator",
      category: "production" as const,
      color: "#14b8a6",
      managerial: false,
    },
    {
      name: "Project Coordinator",
      category: "operations" as const,
      color: "#f59e0b",
      managerial: false,
    },
  ];
  for (const designation of designationSeed) {
    await db.insert(s.designations).values({
      name: designation.name,
      category: designation.category,
      color: designation.color,
      isManagerial: designation.managerial,
    });
  }

  /* ------------------------------ Skills --------------------------- */

  const skillSeed = ["Scheduling", "Project planning", "Budget tracking", "Vendor management", "Show calling"];
  for (const name of skillSeed) {
    await db.insert(s.skills).values({ name });
  }

  /* ------------------------------ Admin ---------------------------- */

  const [admin] = await db
    .insert(s.users)
    .values({
      name: "Workspace Admin",
      email: ADMIN_EMAIL,
      passwordHash: hashPassword(ADMIN_PASSWORD),
      roleId: superAdminRole.id,
      isActive: true,
    })
    .returning({ id: s.users.id });

  await db.insert(s.auditLogs).values({
    actorId: admin.id,
    action: "workspace.initialized",
    entityType: "workspace",
    entityId: null,
    summary: "Workspace created with production-team roles. No projects or people added yet.",
    after: {
      roles: DEFAULT_ROLES.map((role) => role.name),
      designations: designationSeed.map((designation) => designation.name),
    },
  });

  await db.insert(s.notifications).values({
    userId: admin.id,
    type: "reminder",
    title: "Start with your production team",
    body: "Add your project managers, production managers and coordinators on the Team page. Then create a production and place people on the calendar.",
    link: "/guide",
    entityType: "workspace",
    entityId: null,
  });

  await db.insert(s.settings).values([
    {
      key: "workspace",
      value: {
        companyName: COMPANY_NAME,
        timezone: "Asia/Dubai",
        currency: "AED",
        weekStartsOn: 1,
        workingDays: [1, 2, 3, 4, 5],
      },
      updatedById: admin.id,
    },
    {
      key: "notifications",
      value: {
        conflictAlerts: true,
        assignmentChanges: true,
        dailyDigest: false,
        reminderDays: 3,
      },
      updatedById: admin.id,
    },
  ]);

  const counts = await db.execute<{ table_name: string; count: string }>(sql`
    SELECT 'roles' AS table_name, COUNT(*)::text AS count FROM roles
    UNION ALL SELECT 'designations', COUNT(*)::text FROM designations
    UNION ALL SELECT 'employees', COUNT(*)::text FROM employees
    UNION ALL SELECT 'projects', COUNT(*)::text FROM projects
    UNION ALL SELECT 'assignments', COUNT(*)::text FROM project_assignments
  `);

  console.log("[seed] Production team workspace ready:");
  for (const row of counts.rows) console.log(`   ${row.table_name.padEnd(14)} ${row.count}`);
  if (PASSWORD_FROM_ENV) {
    console.log(`[seed] Sign in as ${ADMIN_EMAIL} with the password in SEED_ADMIN_PASSWORD.`);
  } else {
    console.log(`[seed] Sign in as ${ADMIN_EMAIL} with this one-time generated password (save it now; it is not stored anywhere else):`);
    console.log(`       ${ADMIN_PASSWORD}`);
  }
  await close();
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
