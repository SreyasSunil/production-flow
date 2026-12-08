import { z } from "zod";
import { api, parseSearchParams, requireApiPermission } from "@/lib/api";
import { getDb } from "@/server/db/client";
import { listExpiringDocuments } from "@/server/services/employee-records";
import { DOCUMENT_EXPIRY_WARNING_DAYS } from "@/lib/constants";

const schema = z.object({ days: z.coerce.number().int().min(0).max(365).default(DOCUMENT_EXPIRY_WARNING_DAYS) });

export const GET = api(async (req) => {
  const user = await requireApiPermission("employees.view");
  const { days } = parseSearchParams(req, schema);
  const db = await getDb();
  return { days, items: await listExpiringDocuments(db, user, days) };
});
