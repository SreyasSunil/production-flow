import { z } from "zod";
import { api, requireApiPermission } from "@/lib/api";
import { getDb } from "@/server/db/client";
import { calendarExport } from "@/server/services/exports";
import { addDaysOnly, todayDateOnly } from "@/lib/dates";

const schema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export const GET = api(async (req) => {
  const user = await requireApiPermission("exports.run");
  const parsed = schema.safeParse({
    from: req.nextUrl.searchParams.get("from") ?? undefined,
    to: req.nextUrl.searchParams.get("to") ?? undefined,
  });
  const today = todayDateOnly();
  const from = parsed.success ? parsed.data.from ?? addDaysOnly(today, -30) : addDaysOnly(today, -30);
  const to = parsed.success ? parsed.data.to ?? addDaysOnly(today, 60) : addDaysOnly(today, 60);
  const db = await getDb();
  const { filename, body } = await calendarExport(db, user, { from, to });
  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
});
