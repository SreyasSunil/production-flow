import { z } from "zod";
import { api, parseBody, requireApiPermission } from "@/lib/api";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { updateSettings } from "@/server/services/admin";

const bodySchema = z.object({
  entries: z.array(z.object({ key: z.string().min(1).max(100), value: z.unknown() })).min(1).max(20),
});

export const PUT = api(async (req) => {
  const actor = await requireApiPermission("admin.settings");
  const input = await parseBody(req, bodySchema);
  const db = await getDb();
  const meta = await requestMeta();
  return updateSettings(db, actor, input.entries, meta);
});
