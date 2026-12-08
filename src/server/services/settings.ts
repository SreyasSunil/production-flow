import { eq } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import type { AuthUser } from "@/lib/auth";
import { sessions, settings, users } from "@/server/db/schema";
import { ConflictError, ValidationError } from "@/lib/errors";
import { hashPassword, verifyPassword } from "@/lib/password";
import { writeAudit } from "@/server/events";

type RequestMeta = { ip?: string | null; userAgent?: string | null };

export const DEFAULT_WORKSPACE_SETTINGS = {
  companyName: "ProductionFlow AV",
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

export async function changePassword(
  db: AppDatabase,
  actor: AuthUser,
  input: { currentPassword: string; newPassword: string; currentTokenHash?: string | null },
  meta: RequestMeta = {},
) {
  const [row] = await db
    .select({ id: users.id, passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.id, actor.id))
    .limit(1);
  if (!row) throw new ValidationError("Account not found.");
  if (!verifyPassword(input.currentPassword, row.passwordHash)) {
    throw new ValidationError("Your current password is incorrect.");
  }
  await db
    .update(users)
    .set({ passwordHash: hashPassword(input.newPassword), updatedAt: new Date() })
    .where(eq(users.id, actor.id));

  // Invalidate every other session for this user; keep the active one.
  if (input.currentTokenHash) {
    await db.delete(sessions).where(eq(sessions.userId, actor.id));
  }

  await writeAudit(db, {
    actorId: actor.id,
    action: "password.changed",
    entityType: "user",
    entityId: actor.id,
    summary: "Changed account password.",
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
