import { and, count, desc, eq, inArray, isNull } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import type { AuthUser } from "@/lib/auth";
import { notifications } from "@/server/db/schema";
import type { NotificationItem } from "@/lib/types";

export async function listNotifications(
  db: AppDatabase,
  user: AuthUser,
  options: { limit?: number; unreadOnly?: boolean } = {},
): Promise<{ items: NotificationItem[]; unread: number }> {
  const conditions = [eq(notifications.userId, user.id)];
  if (options.unreadOnly) conditions.push(isNull(notifications.readAt));

  const [rows, unreadRows] = await Promise.all([
    db
      .select()
      .from(notifications)
      .where(and(...conditions))
      .orderBy(desc(notifications.createdAt))
      .limit(options.limit ?? 20),
    db
      .select({ total: count() })
      .from(notifications)
      .where(and(eq(notifications.userId, user.id), isNull(notifications.readAt))),
  ]);

  return {
    items: rows.map((row) => ({
      id: row.id,
      type: row.type,
      title: row.title,
      body: row.body,
      link: row.link,
      readAt: row.readAt ? new Date(row.readAt).toISOString() : null,
      createdAt: new Date(row.createdAt).toISOString(),
    })),
    unread: Number(unreadRows[0]?.total ?? 0),
  };
}

export async function markNotificationsRead(
  db: AppDatabase,
  user: AuthUser,
  input: { ids?: string[]; all?: boolean },
) {
  if (input.all) {
    await db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(and(eq(notifications.userId, user.id), isNull(notifications.readAt)));
    return { ok: true };
  }
  if (input.ids?.length) {
    await db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(and(eq(notifications.userId, user.id), inArray(notifications.id, input.ids)));
  }
  return { ok: true };
}
