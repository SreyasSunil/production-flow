import { api, requireApiUser } from "@/lib/api";
import { getDb } from "@/server/db/client";
import { currentSessionHash, requestMeta } from "@/lib/auth";
import { revokeOtherSessions } from "@/server/services/passwords";
import { writeAudit } from "@/server/events";

/** "Sign out of other devices" on My profile: keeps this browser, ends every other session. */
export const DELETE = api(async () => {
  const user = await requireApiUser();
  const db = await getDb();
  const signedOut = await revokeOtherSessions(db, user.id, await currentSessionHash());
  const meta = await requestMeta();
  await writeAudit(db, {
    actorId: user.id,
    action: "auth.signed_out_other_devices",
    entityType: "user",
    entityId: user.id,
    summary: `Signed out of ${signedOut} other device${signedOut === 1 ? "" : "s"}.`,
    ...meta,
  });
  return { ok: true, signedOut };
});
