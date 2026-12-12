import { api, parseBody, requireApiPermission } from "@/lib/api";
import { tripPreviewSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { previewTrip } from "@/server/services/travel";

/** What a trip would do to the visa (days left, warnings, blocks) before it is saved. */
export const POST = api(async (req) => {
  const user = await requireApiPermission("employees.view");
  const input = await parseBody(req, tripPreviewSchema);
  const db = await getDb();
  return previewTrip(db, user, input);
});
