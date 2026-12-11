import { api, requireApiPermission } from "@/lib/api";
import { getDb } from "@/server/db/client";
import { listExpiringVisas } from "@/server/services/visas";

/** Visas that have expired or are inside their type's alert window, for crew this login can see. */
export const GET = api(async () => {
  const user = await requireApiPermission("employees.view");
  const db = await getDb();
  return { items: await listExpiringVisas(db, user) };
});
