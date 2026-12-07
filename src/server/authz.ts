import { and, eq, exists, or } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import { designations, projectAssignments, projects } from "@/server/db/schema";
import type { AuthUser } from "@/lib/auth";
import { ForbiddenError, NotFoundError } from "@/lib/errors";

export type ProjectAccessMode = "view" | "manage";

/** Correlated EXISTS: the current user has an assignment on this project. */
export function assignedProjectExists(db: AppDatabase, employeeId: string) {
  return exists(
    db
      .select({ one: projectAssignments.id })
      .from(projectAssignments)
      .where(
        and(
          eq(projectAssignments.projectId, projects.id),
          eq(projectAssignments.employeeId, employeeId),
        ),
      ),
  );
}

/**
 * Returns an SQL predicate limiting projects to those the user may see.
 * Global roles (Super Admin / Management) see everything.
 */
export function visibleProjectCondition(db: AppDatabase, user: AuthUser) {
  if (user.isGlobal) return undefined;
  const clauses: SQL[] = [eq(projects.createdById, user.id)];
  if (user.employeeId) clauses.push(assignedProjectExists(db, user.employeeId));
  return or(...clauses);
}

export async function assertProjectAccess(
  db: AppDatabase,
  user: AuthUser,
  projectId: string,
  mode: ProjectAccessMode = "view",
) {
  const rows = await db
    .select({
      id: projects.id,
      name: projects.name,
      createdById: projects.createdById,
      archivedAt: projects.archivedAt,
      startDate: projects.startDate,
      endDate: projects.endDate,
    })
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);

  const project = rows[0];
  if (!project) throw new NotFoundError("Project not found.");

  if (user.isGlobal) return project;
  if (project.createdById === user.id) return project;
  if (!user.employeeId) throw new ForbiddenError("You do not have access to this project.");

  const memberships = await db
    .select({
      id: projectAssignments.id,
      isManagerial: designations.isManagerial,
    })
    .from(projectAssignments)
    .innerJoin(designations, eq(designations.id, projectAssignments.designationId))
    .where(
      and(
        eq(projectAssignments.projectId, projectId),
        eq(projectAssignments.employeeId, user.employeeId),
      ),
    );

  if (memberships.length === 0) {
    throw new ForbiddenError("You do not have access to this project.");
  }
  if (mode === "manage" && !memberships.some((m) => m.isManagerial)) {
    throw new ForbiddenError("Only project leadership can manage this project.");
  }
  return project;
}

/** Projects the user may access, as an array of IDs (used by export/report layers). */
export async function visibleProjectIds(db: AppDatabase, user: AuthUser): Promise<string[] | null> {
  if (user.isGlobal) return null;
  const rows = await db
    .select({ id: projects.id })
    .from(projects)
    .where(visibleProjectCondition(db, user));
  return rows.map((row) => row.id);
}
