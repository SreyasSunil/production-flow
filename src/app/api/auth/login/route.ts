import { eq } from "drizzle-orm";
import { api, parseBody, json } from "@/lib/api";
import { loginSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { roles, users } from "@/server/db/schema";
import {
  assertLoginAllowed,
  clearLoginFailures,
  issueSession,
  recordLoginFailure,
  requestMeta,
  setSessionCookie,
  touchUserLogin,
} from "@/lib/auth";
import { verifyPassword } from "@/lib/password";
import { writeAudit } from "@/server/events";
import { ValidationError } from "@/lib/errors";

export const POST = api(async (req) => {
  const { email, password } = await parseBody(req, loginSchema);
  const normalized = email.toLowerCase();
  assertLoginAllowed(normalized);

  const db = await getDb();
  const [row] = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      passwordHash: users.passwordHash,
      isActive: users.isActive,
      roleKey: roles.key,
      roleName: roles.name,
    })
    .from(users)
    .innerJoin(roles, eq(roles.id, users.roleId))
    .where(eq(users.email, normalized))
    .limit(1);

  if (!row || !verifyPassword(password, row.passwordHash)) {
    recordLoginFailure(normalized);
    throw new ValidationError("Incorrect email or password.");
  }
  if (!row.isActive) {
    throw new ValidationError("This account has been deactivated. Contact an administrator.");
  }

  clearLoginFailures(normalized);
  const meta = await requestMeta();
  const session = await issueSession(row.id, meta);
  await setSessionCookie(session.token, session.expiresAt);
  await touchUserLogin(row.id);
  await writeAudit(db, {
    actorId: row.id,
    action: "auth.login",
    entityType: "user",
    entityId: row.id,
    summary: `${row.name} signed in.`,
    ip: meta.ip,
    userAgent: meta.userAgent,
  });

  return json({
    user: {
      id: row.id,
      email: row.email,
      name: row.name,
      roleKey: row.roleKey,
      roleName: row.roleName,
    },
  });
});
