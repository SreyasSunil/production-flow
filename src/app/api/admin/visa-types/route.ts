import { api, parseBody, requireApiPermission } from "@/lib/api";
import { visaTypeSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { createVisaType } from "@/server/services/crew-setup";

export const POST = api(async (req) => {
  const actor = await requireApiPermission("admin.taxonomy");
  const input = await parseBody(req, visaTypeSchema);
  const db = await getDb();
  return createVisaType(db, actor, input, await requestMeta());
});
