import { and, eq, inArray } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import {
  assignmentChangeEvents,
  auditLogs,
  notifications,
  projects,
  roles,
  users,
} from "@/server/db/schema";

type DbLike = AppDatabase;

export async function writeAudit(
  db: DbLike,
  input: {
    actorId: string | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    summary?: string | null;
    before?: unknown;
    after?: unknown;
    ip?: string | null;
    userAgent?: string | null;
    createdAt?: Date;
  },
) {
  await db.insert(auditLogs).values({
    actorId: input.actorId,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId ?? null,
    summary: input.summary ?? null,
    before: input.before ?? null,
    after: input.after ?? null,
    ipAddress: input.ip ?? null,
    userAgent: input.userAgent ?? null,
    createdAt: input.createdAt,
  });
}

export async function recordAssignmentEvent(
  db: DbLike,
  values: typeof assignmentChangeEvents.$inferInsert,
) {
  const [row] = await db.insert(assignmentChangeEvents).values(values).returning({
    id: assignmentChangeEvents.id,
  });
  return row.id;
}

/**
 * Notifies the assigned team member and the project owner. Conflict overrides
 * additionally alert workspace management.
 */
export async function notifyAssignmentStakeholders(
  db: DbLike,
  input: {
    employeeId: string;
    projectId: string;
    actorId: string | null;
    type: "assignment" | "conflict" | "project" | "reminder" | "system";
    title: string;
    body: string;
    link: string;
  },
) {
  const employeeUsers = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.employeeId, input.employeeId), eq(users.isActive, true)));

  const projectRows = await db
    .select({ createdById: projects.createdById })
    .from(projects)
    .where(eq(projects.id, input.projectId))
    .limit(1);

  const recipients = new Set<string>();
  for (const row of employeeUsers) recipients.add(row.id);
  if (projectRows[0]?.createdById) recipients.add(projectRows[0].createdById);

  if (input.type === "conflict") {
    const management = await db
      .select({ id: users.id })
      .from(users)
      .innerJoin(roles, eq(roles.id, users.roleId))
      .where(and(eq(users.isActive, true), inArray(roles.key, ["super_admin", "management"])));
    for (const row of management) recipients.add(row.id);
  }

  if (input.actorId) recipients.delete(input.actorId);
  if (recipients.size === 0) return;

  await db.insert(notifications).values(
    [...recipients].map((userId) => ({
      userId,
      type: input.type,
      title: input.title,
      body: input.body,
      link: input.link,
      entityType: "project",
      entityId: input.projectId,
    })),
  );
}
