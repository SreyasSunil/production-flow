import { and, eq } from "drizzle-orm";
import { createStandaloneDb, type AppDatabase } from "@/server/db/client";
import type { AuthUser } from "@/lib/auth";
import {
  departments,
  designations,
  employees,
  projects,
  roles,
  users,
} from "@/server/db/schema";

export type TestContext = {
  db: AppDatabase;
  close: () => Promise<void>;
  fixtures: Awaited<ReturnType<typeof seedFixtures>>;
};

export type TestFixtures = {
  departmentId: string;
  designationId: string;
  managerDesignationId: string;
  activeEmployeeId: string;
  onLeaveEmployeeId: string;
  managerEmployeeId: string;
  projectAId: string;
  projectBId: string;
  userId: string;
  outsiderId: string;
  superAdmin: AuthUser;
};

let counter = 0;
function uniq(prefix: string) {
  counter += 1;
  return `${prefix}-${counter}-${Math.random().toString(36).slice(2, 8)}`;
}

export function makeUser(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    id: uniq("user"),
    email: `${uniq("email")}@example.test`,
    name: "Test Operator",
    roleId: uniq("role"),
    roleKey: "super_admin",
    roleName: "Super Admin",
    permissions: ["assignments.override_conflicts"],
    employeeId: null,
    employeeName: null,
    designationName: null,
    avatarColor: "#6366f1",
    isGlobal: true,
    mustChangePassword: false,
    crewScope: { departmentIds: null, branchIds: null },
    ...overrides,
  };
}

export async function createTestDb(): Promise<TestContext> {
  const { db, close } = await createStandaloneDb();
  const fixtures = await seedFixtures(db);
  return { db, close, fixtures };
}

async function seedFixtures(db: AppDatabase): Promise<TestFixtures> {
  const [department] = await db
    .insert(departments)
    .values({ name: `Technical ${uniq("d")}`, code: uniq("T").slice(0, 12) })
    .returning({ id: departments.id });

  const [designation] = await db
    .insert(designations)
    .values({ name: `Technician ${uniq("g")}`, category: "technical" })
    .returning({ id: designations.id });

  const [managerDesignation] = await db
    .insert(designations)
    .values({ name: `Producer ${uniq("g")}`, category: "management", isManagerial: true })
    .returning({ id: designations.id });

  const [role] = await db
    .insert(roles)
    .values({ key: uniq("role"), name: "Super Admin", isSystem: true, rank: 1 })
    .returning({ id: roles.id });

  const [operator] = await db
    .insert(users)
    .values({
      email: `${uniq("operator")}@example.test`,
      name: "Test Operator",
      passwordHash: "scrypt:test:test",
      roleId: role.id,
    })
    .returning({ id: users.id, email: users.email, name: users.name });

  const [outsider] = await db
    .insert(users)
    .values({
      email: `${uniq("outsider")}@example.test`,
      name: "Outside User",
      passwordHash: "scrypt:test:test",
      roleId: role.id,
    })
    .returning({ id: users.id, email: users.email, name: users.name });

  async function createEmployee(
    label: string,
    status: "active" | "on_leave" | "inactive",
    designationId: string,
  ) {
    const [row] = await db
      .insert(employees)
      .values({
        employeeCode: uniq("E").slice(0, 24),
        firstName: label,
        lastName: "Tester",
        email: `${uniq(label)}@example.test`,
        designationId,
        departmentId: department.id,
        status,
        timezone: "UTC",
      })
      .returning({ id: employees.id });
    return row.id;
  }

  const activeEmployeeId = await createEmployee("Active", "active", designation.id);
  const onLeaveEmployeeId = await createEmployee("Leave", "on_leave", designation.id);
  const managerEmployeeId = await createEmployee("Manager", "active", managerDesignation.id);

  const [projectA] = await db
    .insert(projects)
    .values({
      projectCode: uniq("PA").slice(0, 30),
      name: "Project Alpha",
      startDate: "2030-01-01",
      endDate: "2030-01-31",
      status: "confirmed",
    })
    .returning({ id: projects.id });

  const [projectB] = await db
    .insert(projects)
    .values({
      projectCode: uniq("PB").slice(0, 30),
      name: "Project Beta",
      startDate: "2030-02-01",
      endDate: "2030-02-28",
      status: "planning",
    })
    .returning({ id: projects.id });

  const superAdmin = makeUser({
    id: operator.id,
    email: operator.email,
    name: operator.name,
    roleId: role.id,
    roleKey: "super_admin",
    roleName: "Super Admin",
    permissions: ["assignments.override_conflicts"],
    isGlobal: true,
  });

  return {
    departmentId: department.id,
    designationId: designation.id,
    managerDesignationId: managerDesignation.id,
    activeEmployeeId,
    onLeaveEmployeeId,
    managerEmployeeId,
    projectAId: projectA.id,
    projectBId: projectB.id,
    userId: operator.id,
    outsiderId: outsider.id,
    superAdmin,
  };
}

/** Creates an assignment row directly (bypassing the service) for detection tests. */
export async function insertRawAssignment(
  db: AppDatabase,
  input: {
    projectId: string;
    employeeId: string;
    designationId: string;
    startDate: string;
    endDate: string;
    status?: "planned" | "confirmed" | "active" | "completed" | "cancelled";
    userId: string;
  },
) {
  const { projectAssignments } = await import("@/server/db/schema");
  const [row] = await db
    .insert(projectAssignments)
    .values({
      projectId: input.projectId,
      employeeId: input.employeeId,
      designationId: input.designationId,
      startDate: input.startDate,
      endDate: input.endDate,
      status: input.status ?? "planned",
      assignedById: input.userId,
    })
    .returning({ id: projectAssignments.id });
  return row.id;
}

export async function countRows(db: AppDatabase, table: "assignment_change_events" | "audit_logs") {
  const { sql } = await import("drizzle-orm");
  const result = await db.execute<{ count: string }>(sql.raw(`SELECT COUNT(*)::text AS count FROM ${table}`));
  return Number(result.rows[0]?.count ?? 0);
}

export { and, eq };
