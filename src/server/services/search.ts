import { and, eq, ilike, or, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import type { AuthUser } from "@/lib/auth";
import { clients, employees, designations, projects } from "@/server/db/schema";
import { crewScopeCondition } from "@/server/scope";
import { visibleProjectCondition } from "@/server/authz";
import type { SearchResults } from "@/lib/types";

const PAGES: Array<{ href: string; label: string; keywords: string }> = [
  { href: "/calendar", label: "Crew Calendar", keywords: "schedule timeline week month team" },
  { href: "/projects", label: "Projects", keywords: "productions shows events clients venues" },
  { href: "/team", label: "Crew", keywords: "people employees staff availability designations" },
  { href: "/history", label: "History", keywords: "audit changelog events log changes" },
  { href: "/guide", label: "Quick start", keywords: "help how to setup onboarding guide" },
  { href: "/settings", label: "Settings", keywords: "workspace notifications profile password" },
];

export async function globalSearch(
  db: AppDatabase,
  user: AuthUser,
  term: string,
  limit = 6,
): Promise<SearchResults> {
  const query = term.trim();
  if (query.length < 2) return { projects: [], employees: [], clients: [], pages: [] };
  const like = `%${query}%`;

  const projectScope = visibleProjectCondition(db, user);
  const projectConditions: SQL[] = [
    or(ilike(projects.name, like), ilike(projects.projectCode, like), ilike(clients.name, like))!,
  ];
  if (projectScope) projectConditions.push(projectScope);

  const pageMatches = PAGES.filter((page) =>
    `${page.label} ${page.keywords}`.toLowerCase().includes(query.toLowerCase()),
  ).slice(0, limit);

  const wantsPeople = user.permissions.includes("employees.view");
  const wantsProjects = user.permissions.includes("projects.view");

  const [projectRows, employeeRows, clientRows] = await Promise.all([
    wantsProjects
      ? db
          .select({
            id: projects.id,
            name: projects.name,
            projectCode: projects.projectCode,
            status: projects.status,
          })
          .from(projects)
          .leftJoin(clients, eq(clients.id, projects.clientId))
          .where(and(...projectConditions))
          .orderBy(projects.startDate)
          .limit(limit)
      : Promise.resolve([]),
    wantsPeople
      ? db
          .select({
            id: employees.id,
            firstName: employees.firstName,
            lastName: employees.lastName,
            status: employees.status,
            designationName: designations.name,
          })
          .from(employees)
          .innerJoin(designations, eq(designations.id, employees.designationId))
          .where(
            and(
              crewScopeCondition(user),
              or(
              ilike(employees.firstName, like),
              ilike(employees.lastName, like),
              ilike(employees.email, like),
              ilike(employees.employeeCode, like),
              ilike(designations.name, like),
              ),
            ),
          )
          .orderBy(employees.firstName)
          .limit(limit)
      : Promise.resolve([]),
    db
      .select({ id: clients.id, name: clients.name })
      .from(clients)
      .where(ilike(clients.name, like))
      .orderBy(clients.name)
      .limit(limit),
  ]);

  return {
    projects: projectRows,
    employees: employeeRows.map((row) => ({
      id: row.id,
      name: `${row.firstName} ${row.lastName}`,
      designationName: row.designationName,
      status: row.status,
    })),
    clients: clientRows,
    pages: pageMatches.map(({ href, label }) => ({ href, label })),
  };
}

/** Recently viewed projects / people, derived from audit activity when available. */
export async function recentActivity(db: AppDatabase, user: AuthUser, limit = 8) {
  const scope = visibleProjectCondition(db, user);
  const conditions: SQL[] = [sql`1 = 1`];
  if (scope) conditions.push(scope);
  const rows = await db
    .select({
      id: projects.id,
      name: projects.name,
      projectCode: projects.projectCode,
      status: projects.status,
      updatedAt: projects.updatedAt,
    })
    .from(projects)
    .where(and(...conditions))
    .orderBy(sql`${projects.updatedAt} desc`)
    .limit(limit);
  return rows.map((row) => ({ ...row, updatedAt: new Date(row.updatedAt).toISOString() }));
}
