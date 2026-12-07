import { asc, eq } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import type { AuthUser } from "@/lib/auth";
import { projectMilestones, projects } from "@/server/db/schema";
import { assertProjectAccess } from "@/server/authz";
import { NotFoundError } from "@/lib/errors";
import { writeAudit } from "@/server/events";
import type { Milestone } from "@/lib/types";

type RequestMeta = { ip?: string | null; userAgent?: string | null };

function toTimestamp(value: string, edge: "start" | "end", allDay = true) {
  if (value.includes("T")) return new Date(value);
  return new Date(`${value.slice(0, 10)}T${edge === "start" ? "09:00:00" : "18:00:00"}`);
}

function toMilestone(row: typeof projectMilestones.$inferSelect): Milestone {
  return {
    id: row.id,
    projectId: row.projectId,
    title: row.title,
    description: row.description,
    phase: row.phase,
    status: row.status,
    startAt: new Date(row.startAt).toISOString(),
    endAt: row.endAt ? new Date(row.endAt).toISOString() : null,
    allDay: row.allDay,
    sortOrder: row.sortOrder,
  };
}

export async function listMilestones(db: AppDatabase, projectId: string): Promise<Milestone[]> {
  const rows = await db
    .select()
    .from(projectMilestones)
    .where(eq(projectMilestones.projectId, projectId))
    .orderBy(asc(projectMilestones.startAt), asc(projectMilestones.sortOrder));
  return rows.map(toMilestone);
}

export async function createMilestone(
  db: AppDatabase,
  user: AuthUser,
  projectId: string,
  input: {
    title: string;
    description?: string | null;
    phase?: string;
    status?: string;
    startAt: string;
    endAt?: string | null;
    allDay?: boolean;
    sortOrder?: number;
  },
  meta: RequestMeta = {},
): Promise<Milestone> {
  const project = await assertProjectAccess(db, user, projectId, "manage");
  const allDay = input.allDay ?? true;
  const [row] = await db
    .insert(projectMilestones)
    .values({
      projectId,
      title: input.title,
      description: input.description ?? null,
      phase: (input.phase as "custom") ?? "custom",
      status: (input.status as "pending") ?? "pending",
      startAt: toTimestamp(input.startAt, "start", allDay),
      endAt: input.endAt ? toTimestamp(input.endAt, "end", allDay) : null,
      allDay,
      sortOrder: input.sortOrder ?? 0,
    })
    .returning();

  await writeAudit(db, {
    actorId: user.id,
    action: "milestone.created",
    entityType: "project_milestone",
    entityId: row.id,
    summary: `Added milestone “${input.title}” to ${project.name}.`,
    after: input,
    ...meta,
  });
  return toMilestone(row);
}

export async function updateMilestone(
  db: AppDatabase,
  user: AuthUser,
  id: string,
  patch: {
    title?: string;
    description?: string | null;
    phase?: string;
    status?: string;
    startAt?: string;
    endAt?: string | null;
    allDay?: boolean;
    sortOrder?: number;
  },
  meta: RequestMeta = {},
): Promise<Milestone> {
  const [current] = await db
    .select()
    .from(projectMilestones)
    .where(eq(projectMilestones.id, id))
    .limit(1);
  if (!current) throw new NotFoundError("Milestone not found.");
  await assertProjectAccess(db, user, current.projectId, "manage");

  const allDay = patch.allDay ?? current.allDay;
  const [row] = await db
    .update(projectMilestones)
    .set({
      title: patch.title ?? current.title,
      description: patch.description !== undefined ? patch.description : current.description,
      phase: (patch.phase as "custom") ?? current.phase,
      status: (patch.status as "pending") ?? current.status,
      startAt: patch.startAt ? toTimestamp(patch.startAt, "start", allDay) : current.startAt,
      endAt:
        patch.endAt !== undefined
          ? patch.endAt
            ? toTimestamp(patch.endAt, "end", allDay)
            : null
          : current.endAt,
      allDay,
      sortOrder: patch.sortOrder ?? current.sortOrder,
      updatedAt: new Date(),
    })
    .where(eq(projectMilestones.id, id))
    .returning();

  await writeAudit(db, {
    actorId: user.id,
    action: "milestone.updated",
    entityType: "project_milestone",
    entityId: id,
    summary: `Updated milestone “${current.title}”.`,
    before: current,
    after: patch,
    ...meta,
  });
  return toMilestone(row);
}

export async function deleteMilestone(
  db: AppDatabase,
  user: AuthUser,
  id: string,
  meta: RequestMeta = {},
) {
  const [current] = await db
    .select()
    .from(projectMilestones)
    .where(eq(projectMilestones.id, id))
    .limit(1);
  if (!current) throw new NotFoundError("Milestone not found.");
  await assertProjectAccess(db, user, current.projectId, "manage");
  await db.delete(projectMilestones).where(eq(projectMilestones.id, id));
  await writeAudit(db, {
    actorId: user.id,
    action: "milestone.deleted",
    entityType: "project_milestone",
    entityId: id,
    summary: `Removed milestone “${current.title}”.`,
    before: current,
    ...meta,
  });
  return { ok: true };
}

/** Ensure a project exists before listing its milestones. */
export async function assertProjectExists(db: AppDatabase, projectId: string) {
  const [row] = await db.select({ id: projects.id }).from(projects).where(eq(projects.id, projectId)).limit(1);
  if (!row) throw new NotFoundError("Project not found.");
  return row;
}
