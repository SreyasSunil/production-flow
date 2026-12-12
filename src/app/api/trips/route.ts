import { api, parseBody, parseSearchParams, requireApiPermission } from "@/lib/api";
import { tripCreateSchema, tripFilterSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { createTrip, listTrips } from "@/server/services/travel";

export const GET = api(async (req) => {
  const user = await requireApiPermission("employees.view");
  const filters = parseSearchParams(req, tripFilterSchema);
  const db = await getDb();
  return { items: await listTrips(db, user, filters) };
});

export const POST = api(async (req) => {
  const user = await requireApiPermission("travel.manage");
  const input = await parseBody(req, tripCreateSchema);
  const db = await getDb();
  return createTrip(db, user, input, await requestMeta());
});
