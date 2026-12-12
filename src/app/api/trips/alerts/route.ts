import { api, requireApiPermission } from "@/lib/api";
import { getDb } from "@/server/db/client";
import { travelAlerts } from "@/server/services/travel";

/** Arrivals and departures in the next two weeks, and visas running out of days. */
export const GET = api(async () => {
  const user = await requireApiPermission("employees.view");
  const db = await getDb();
  return travelAlerts(db, user);
});
