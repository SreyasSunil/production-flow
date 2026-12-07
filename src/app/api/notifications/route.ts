import { api, requireApiUser } from "@/lib/api";
import { getDb } from "@/server/db/client";
import { listNotifications } from "@/server/services/notifications";

export const GET = api(async (req) => {
  const user = await requireApiUser();
  const db = await getDb();
  const limit = Math.min(50, Number(req.nextUrl.searchParams.get("limit") ?? 20) || 20);
  const unreadOnly = req.nextUrl.searchParams.get("unread") === "true";
  return listNotifications(db, user, { limit, unreadOnly });
});
