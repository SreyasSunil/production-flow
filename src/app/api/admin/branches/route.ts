import { api, parseBody, requireApiPermission } from "@/lib/api";
import { branchSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { createBranch } from "@/server/services/crew-setup";

export const POST = api(async (req) => {
  const actor = await requireApiPermission("admin.taxonomy");
  const input = await parseBody(req, branchSchema);
  const db = await getDb();
  return createBranch(db, actor, input, await requestMeta());
});
