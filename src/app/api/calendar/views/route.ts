import { api, parseBody, requireApiUser } from "@/lib/api";
import { savedViewSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { createSavedView, listSavedViews } from "@/server/services/saved-views";

export const GET = api(async () => {
  const user = await requireApiUser();
  const db = await getDb();
  return { items: await listSavedViews(db, user) };
});

export const POST = api(async (req) => {
  const user = await requireApiUser();
  const input = await parseBody(req, savedViewSchema);
  const db = await getDb();
  return createSavedView(db, user, input);
});
