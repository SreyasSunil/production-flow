import { z } from "zod";
import { api, requireApiPermission } from "@/lib/api";
import { getDb } from "@/server/db/client";
import { listAuditLogs } from "@/server/services/admin";

const querySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(30),
  entityType: z.string().max(60).optional(),
  actorId: z.string().uuid().optional(),
});

export const GET = api(async (req) => {
  await requireApiPermission("admin.users");
  const params: Record<string, string> = {};
  req.nextUrl.searchParams.forEach((value, key) => {
    if (value) params[key] = value;
  });
  const query = querySchema.parse(params);
  const db = await getDb();
  return listAuditLogs(db, query);
});
