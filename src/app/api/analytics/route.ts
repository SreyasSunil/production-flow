import { z } from "zod";
import { api, parseSearchParams, requireApiPermission } from "@/lib/api";
import { getDb } from "@/server/db/client";
import { getAnalytics } from "@/server/services/analytics";
import { addDaysOnly, todayDateOnly } from "@/lib/dates";

const schema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export const GET = api(async (req) => {
  const user = await requireApiPermission("analytics.view");
  const params = parseSearchParams(req, schema);
  const db = await getDb();
  const today = todayDateOnly();
  const from = params.from ?? addDaysOnly(today, -90);
  const to = params.to ?? addDaysOnly(today, 90);
  return getAnalytics(db, user, { from, to });
});
