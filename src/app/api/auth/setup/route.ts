import { api, parseBody } from "@/lib/api";
import { firstRunSetupSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { issueSession, requestMeta, setSessionCookie, touchUserLogin } from "@/lib/auth";
import { isSetupNeeded, runFirstRunSetup } from "@/server/services/setup";
import { ConflictError } from "@/lib/errors";

export const GET = api(async () => {
  const db = await getDb();
  return { needed: await isSetupNeeded(db) };
});

/** Public on purpose, but only works while the workspace has no users at all. */
export const POST = api(async (req) => {
  const db = await getDb();
  if (!(await isSetupNeeded(db))) throw new ConflictError("This workspace is already set up. Sign in instead.");
  const input = await parseBody(req, firstRunSetupSchema);
  const meta = await requestMeta();
  const { userId } = await runFirstRunSetup(db, input, meta);
  const session = await issueSession(userId, meta);
  await setSessionCookie(session.token, session.expiresAt);
  await touchUserLogin(userId);
  return { ok: true };
});
