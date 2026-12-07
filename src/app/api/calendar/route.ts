import { api, parseSearchParams, requireApiPermission } from "@/lib/api";
import { calendarQuerySchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { getCalendar } from "@/server/services/calendar";

export const GET = api(async (req) => {
  const user = await requireApiPermission("calendar.view");
  const query = parseSearchParams(req, calendarQuerySchema);
  const db = await getDb();
  return getCalendar(db, user, query);
});
