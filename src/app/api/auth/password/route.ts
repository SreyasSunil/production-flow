import { api, parseBody, requireApiUser } from "@/lib/api";
import { changePasswordSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { currentSessionHash, requestMeta } from "@/lib/auth";
import { changeOwnPassword } from "@/server/services/passwords";

export const POST = api(async (req) => {
  // Allowed while a temporary password is pending: this is how the person gets out of that state.
  const user = await requireApiUser({ allowPendingPasswordChange: true });
  const input = await parseBody(req, changePasswordSchema);
  const db = await getDb();
  const meta = await requestMeta();
  return changeOwnPassword(db, user, input, await currentSessionHash(), meta);
});
