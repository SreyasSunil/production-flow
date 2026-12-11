import { eq } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import type { AuthUser } from "@/lib/auth";
import { settings, users } from "@/server/db/schema";
import { ConflictError, ValidationError } from "@/lib/errors";
import { writeAudit } from "@/server/events";

type RequestMeta = { ip?: string | null; userAgent?: string | null };

export const DEFAULT_WORKSPACE_SETTINGS = {
  companyName: "Your company",
  timezone: "Asia/Dubai",
  currency: "AED",
  weekStartsOn: 1,
  workingDays: [1, 2, 3, 4, 5, 6],
  dateFormat: "dd MMM yyyy",
  sidebarCollapsed: false,
};

export const DEFAULT_NOTIFICATION_SETTINGS = {
  conflictAlerts: true,
  assignmentChanges: true,
  dailyDigest: true,
  reminderDays: 3,
};

export async function getWorkspaceSettings(db: AppDatabase) {
  const rows = await db.select().from(settings);
  const map = new Map(rows.map((row) => [row.key, row.value]));
  return {
    workspace: {
      ...DEFAULT_WORKSPACE_SETTINGS,
      ...((map.get("workspace") as Record<string, unknown> | undefined) ?? {}),
    },
    notifications: {
      ...DEFAULT_NOTIFICATION_SETTINGS,
      ...((map.get("notifications") as Record<string, unknown> | undefined) ?? {}),
    },
  };
}

export async function updateProfile(
  db: AppDatabase,
  actor: AuthUser,
  input: { name: string; email: string },
  meta: RequestMeta = {},
) {
  const email = input.email.toLowerCase();
  if (email !== actor.email) {
    const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (existing.length) throw new ConflictError("That email is already in use.");
  }
  await db
    .update(users)
    .set({ name: input.name, email, updatedAt: new Date() })
    .where(eq(users.id, actor.id));
  await writeAudit(db, {
    actorId: actor.id,
    action: "profile.updated",
    entityType: "user",
    entityId: actor.id,
    summary: "Updated own profile.",
    before: { name: actor.name, email: actor.email },
    after: input,
    ...meta,
  });
  return { ok: true };
}

export async function saveNotificationSettings(
  db: AppDatabase,
  actor: AuthUser,
  value: Record<string, unknown>,
  meta: RequestMeta = {},
) {
  await db
    .insert(settings)
    .values({ key: "notifications", value, updatedById: actor.id, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: settings.key,
      set: { value, updatedById: actor.id, updatedAt: new Date() },
    });
  await writeAudit(db, {
    actorId: actor.id,
    action: "settings.notifications_updated",
    entityType: "workspace",
    entityId: null,
    summary: "Updated personal notification preferences.",
    after: value,
    ...meta,
  });
  return { ok: true };
}
