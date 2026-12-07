import { and, eq } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import type { AuthUser } from "@/lib/auth";
import { savedCalendarViews } from "@/server/db/schema";
import { NotFoundError } from "@/lib/errors";
import type { SavedView } from "@/lib/types";

function toView(row: typeof savedCalendarViews.$inferSelect): SavedView {
  return {
    id: row.id,
    name: row.name,
    config: (row.config ?? {}) as Record<string, unknown>,
    isDefault: row.isDefault,
    isShared: row.isShared,
    userId: row.userId,
  };
}

export async function listSavedViews(db: AppDatabase, user: AuthUser): Promise<SavedView[]> {
  const rows = await db
    .select()
    .from(savedCalendarViews)
    .where(eq(savedCalendarViews.userId, user.id))
    .orderBy(savedCalendarViews.createdAt);
  return rows.map(toView);
}

export async function createSavedView(
  db: AppDatabase,
  user: AuthUser,
  input: { name: string; config: Record<string, unknown>; isDefault?: boolean; isShared?: boolean },
): Promise<SavedView> {
  const [row] = await db
    .insert(savedCalendarViews)
    .values({
      userId: user.id,
      name: input.name,
      config: input.config,
      isDefault: input.isDefault ?? false,
      isShared: input.isShared ?? false,
    })
    .returning();
  return toView(row);
}

export async function deleteSavedView(db: AppDatabase, user: AuthUser, id: string) {
  const [row] = await db
    .select({ id: savedCalendarViews.id })
    .from(savedCalendarViews)
    .where(and(eq(savedCalendarViews.id, id), eq(savedCalendarViews.userId, user.id)))
    .limit(1);
  if (!row) throw new NotFoundError("Saved view not found.");
  await db.delete(savedCalendarViews).where(eq(savedCalendarViews.id, id));
  return { ok: true };
}
