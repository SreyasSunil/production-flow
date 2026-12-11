import { api, requireApiUser } from "@/lib/api";
import { clearSessionCookie, requestMeta, revokeCurrentSession } from "@/lib/auth";
import { getDb } from "@/server/db/client";
import { writeAudit } from "@/server/events";

export const POST = api(async () => {
  const user = await requireApiUser({ allowPendingPasswordChange: true });
  await revokeCurrentSession();
  await clearSessionCookie();
  const db = await getDb();
  const meta = await requestMeta();
  await writeAudit(db, {
    actorId: user.id,
    action: "auth.logout",
    entityType: "user",
    entityId: user.id,
    summary: `${user.name} signed out.`,
    ip: meta.ip,
    userAgent: meta.userAgent,
  });
  return { ok: true };
});
