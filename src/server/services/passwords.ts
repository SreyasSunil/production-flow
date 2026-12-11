import { and, eq, ne } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import type { AuthUser } from "@/lib/auth";
import { sessions, users } from "@/server/db/schema";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { hashPassword, verifyPassword } from "@/lib/password";
import { writeAudit } from "@/server/events";

type RequestMeta = { ip?: string | null; userAgent?: string | null };

/** Signs a user out of every device except the session in `keepTokenHash` (if given). */
export async function revokeOtherSessions(db: AppDatabase, userId: string, keepTokenHash: string | null) {
  const condition = keepTokenHash
    ? and(eq(sessions.userId, userId), ne(sessions.tokenHash, keepTokenHash))
    : eq(sessions.userId, userId);
  const removed = await db.delete(sessions).where(condition).returning({ id: sessions.id });
  return removed.length;
}

/**
 * "Change my password" from My profile. Keeps the browser the person is using signed in and
 * signs out everywhere else, because a password change usually means "I'm not sure who else knows it".
 */
export async function changeOwnPassword(
  db: AppDatabase,
  actor: AuthUser,
  input: { currentPassword: string; newPassword: string },
  keepTokenHash: string | null,
  meta: RequestMeta = {},
) {
  const [row] = await db
    .select({ id: users.id, passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.id, actor.id))
    .limit(1);
  if (!row) throw new NotFoundError("Account not found.");
  if (!verifyPassword(input.currentPassword, row.passwordHash)) {
    throw new ValidationError("Your current password is incorrect.");
  }
  if (verifyPassword(input.newPassword, row.passwordHash)) {
    throw new ValidationError("Choose a password that is different from your current one.");
  }

  await db
    .update(users)
    .set({
      passwordHash: hashPassword(input.newPassword),
      mustChangePassword: false,
      passwordChangedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(users.id, actor.id));
  const signedOut = await revokeOtherSessions(db, actor.id, keepTokenHash);

  await writeAudit(db, {
    actorId: actor.id,
    action: "password.changed",
    entityType: "user",
    entityId: actor.id,
    summary: actor.mustChangePassword ? "Chose a new password after an admin reset." : "Changed own password.",
    after: { otherSessionsSignedOut: signedOut },
    ...meta,
  });
  return { ok: true, otherSessionsSignedOut: signedOut };
}

/**
 * An admin sets a new password for someone who forgot theirs. By default the person must pick
 * their own password at next sign-in and is signed out everywhere, so the temporary password
 * the admin knows stops working as soon as it has done its job.
 */
export async function adminResetPassword(
  db: AppDatabase,
  actor: AuthUser,
  userId: string,
  input: { password: string; requireChange: boolean; signOutEverywhere: boolean },
  meta: RequestMeta = {},
) {
  if (userId === actor.id) {
    throw new ValidationError("Change your own password from My profile instead.");
  }
  const [target] = await db
    .select({ id: users.id, email: users.email, name: users.name })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!target) throw new NotFoundError("User not found.");

  await db
    .update(users)
    .set({
      passwordHash: hashPassword(input.password),
      mustChangePassword: input.requireChange,
      passwordChangedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(users.id, userId));
  const signedOut = input.signOutEverywhere ? await revokeOtherSessions(db, userId, null) : 0;

  // Never record the password itself — only what the admin chose to do.
  await writeAudit(db, {
    actorId: actor.id,
    action: "user.password_reset",
    entityType: "user",
    entityId: userId,
    summary: `Reset the password for ${target.email}.`,
    after: { requireChange: input.requireChange, sessionsSignedOut: signedOut },
    ...meta,
  });
  return { ok: true, sessionsSignedOut: signedOut };
}
