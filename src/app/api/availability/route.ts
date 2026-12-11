import { z } from "zod";
import { api, parseBody, requireApiPermission } from "@/lib/api";
import { availabilityCreateSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { createAvailability, listAvailability } from "@/server/services/employees";

const querySchema = z.object({
  employeeId: z.string().uuid().optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export const GET = api(async (req) => {
  const user = await requireApiPermission("availability.view");
  const params: Record<string, string> = {};
  req.nextUrl.searchParams.forEach((value, key) => {
    if (value) params[key] = value;
  });
  const query = querySchema.parse(params);
  const db = await getDb();
  return { items: await listAvailability(db, query, user) };
});

export const POST = api(async (req) => {
  const user = await requireApiPermission("availability.manage");
  const input = await parseBody(req, availabilityCreateSchema);
  const db = await getDb();
  const meta = await requestMeta();
  return createAvailability(db, user, input, meta);
});
