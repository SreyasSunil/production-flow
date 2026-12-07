import { api, parseBody, requireApiUser } from "@/lib/api";
import { changePasswordSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { changePassword } from "@/server/services/settings";

export const POST = api(async (req) => {
  const user = await requireApiUser();
  const input = await parseBody(req, changePasswordSchema);
  const db = await getDb();
  const meta = await requestMeta();
  await changePassword(db, user, input, meta);
  return { ok: true };
});
