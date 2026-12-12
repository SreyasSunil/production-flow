import { asc, eq, sql } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import type { AuthUser } from "@/lib/auth";
import {
  branches,
  clients,
  crewLevels,
  departments,
  designations,
  employees,
  projects,
  roles,
  skills,
  users,
  venues,
  visaTypes,
  crewLegends,
} from "@/server/db/schema";
import { visibleProjectCondition } from "@/server/authz";
import { crewScopeCondition } from "@/server/scope";

export async function getLookups(db: AppDatabase, user: AuthUser) {
  const projectWhere = visibleProjectCondition(db, user) ?? undefined;

  const [
    projectRows,
    employeeRows,
    designationRows,
    departmentRows,
    clientRows,
    venueRows,
    skillRows,
    userRows,
    roleRows,
    branchRows,
    levelRows,
    visaTypeRows,
    legendRows,
  ] = await Promise.all([
      db
        .select({
          id: projects.id,
          name: projects.name,
          projectCode: projects.projectCode,
          status: projects.status,
          color: projects.color,
          startDate: projects.startDate,
          endDate: projects.endDate,
          archivedAt: projects.archivedAt,
        })
        .from(projects)
        .where(projectWhere)
        .orderBy(asc(projects.startDate)),
      db
        .select({
          id: employees.id,
          name: employees.firstName,
          lastName: employees.lastName,
          employeeCode: employees.employeeCode,
          color: employees.avatarColor,
          status: employees.status,
          designationId: employees.designationId,
          designationName: designations.name,
          departmentId: employees.departmentId,
          departmentName: departments.name,
          branchId: employees.branchId,
          crewType: employees.crewType,
        })
        .from(employees)
        .innerJoin(designations, eq(designations.id, employees.designationId))
        .innerJoin(departments, eq(departments.id, employees.departmentId))
        // Pickers only offer crew this login looks after.
        .where(crewScopeCondition(user))
        .orderBy(asc(employees.firstName)),
      db
        .select({
          id: designations.id,
          name: designations.name,
          color: designations.color,
          category: designations.category,
          isManagerial: designations.isManagerial,
          departmentId: designations.departmentId,
          levelId: designations.levelId,
          levelName: crewLevels.name,
          levelRank: crewLevels.rank,
        })
        .from(designations)
        .leftJoin(crewLevels, eq(crewLevels.id, designations.levelId))
        .orderBy(sql`${crewLevels.rank} asc nulls last`, asc(designations.name)),
      db
        .select({ id: departments.id, name: departments.name, code: departments.code, color: departments.color })
        .from(departments)
        .orderBy(asc(departments.name)),
      db.select({ id: clients.id, name: clients.name }).from(clients).orderBy(asc(clients.name)),
      db
        .select({ id: venues.id, name: venues.name, city: venues.city, country: venues.country })
        .from(venues)
        .orderBy(asc(venues.name)),
      db.select({ id: skills.id, name: skills.name, category: skills.category }).from(skills).orderBy(asc(skills.name)),
      db.select({ id: users.id, name: users.name, email: users.email }).from(users).orderBy(asc(users.name)),
      db.select({ id: roles.id, key: roles.key, name: roles.name, rank: roles.rank }).from(roles).orderBy(asc(roles.rank)),
      db
        .select({
          id: branches.id,
          name: branches.name,
          code: branches.code,
          country: branches.country,
          color: branches.color,
          isActive: branches.isActive,
        })
        .from(branches)
        .orderBy(asc(branches.name)),
      db
        .select({ id: crewLevels.id, name: crewLevels.name, rank: crewLevels.rank, color: crewLevels.color })
        .from(crewLevels)
        .orderBy(asc(crewLevels.rank)),
      db
        .select({
          id: visaTypes.id,
          name: visaTypes.name,
          country: visaTypes.country,
          validityDays: visaTypes.validityDays,
          alertDays: visaTypes.alertDays,
          allowedDays: visaTypes.allowedDays,
          isActive: visaTypes.isActive,
        })
        .from(visaTypes)
        .orderBy(asc(visaTypes.name)),
      db
        .select({
          id: crewLegends.id,
          code: crewLegends.code,
          name: crewLegends.name,
          color: crewLegends.color,
          category: crewLegends.category,
          systemKey: crewLegends.systemKey,
          isActive: crewLegends.isActive,
        })
        .from(crewLegends)
        .orderBy(asc(crewLegends.sortOrder), asc(crewLegends.code)),
    ]);

  return {
    projects: projectRows.map((row) => ({
      ...row,
      startDate: String(row.startDate).slice(0, 10),
      endDate: String(row.endDate).slice(0, 10),
      archivedAt: row.archivedAt ? new Date(row.archivedAt).toISOString() : null,
    })),
    employees: employeeRows.map((row) => ({
      ...row,
      name: `${row.name} ${row.lastName}`,
    })),
    designations: designationRows,
    departments: departmentRows,
    clients: clientRows,
    venues: venueRows,
    skills: skillRows,
    users: userRows,
    roles: roleRows,
    branches: branchRows,
    levels: levelRows,
    visaTypes: visaTypeRows,
    legends: legendRows,
    /** The viewer's own scope, so forms can offer only departments and branches they may use. */
    crewScope: user.crewScope,
  };
}

export type LookupsPayload = Awaited<ReturnType<typeof getLookups>>;
