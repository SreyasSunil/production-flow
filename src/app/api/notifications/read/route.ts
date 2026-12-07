import { api, parseBody, requireApiUser } from "@/lib/api";
import { notificationReadSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { markNotificationsRead } from "@/server/services/notifications";

export const POST = api(async (req) => {
  const user = await requireApiUser();
  const input = await parseBody(req, notificationReadSchema);
  const db = await getDb();
  return markNotificationsRead(db, user, input);
});
