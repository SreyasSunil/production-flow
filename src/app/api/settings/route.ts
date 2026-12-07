import { api, parseBody, requireApiUser } from "@/lib/api";
import { z } from "zod";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { getWorkspaceSettings, saveNotificationSettings, updateProfile } from "@/server/services/settings";
import { requirePermission } from "@/lib/auth";

export const GET = api(async () => {
  await requireApiUser();
  const db = await getDb();
  return getWorkspaceSettings(db);
});

const profileBody = z.object({ name: z.string().trim().min(2).max(160), email: z.email() });
const notificationBody = z.record(z.string(), z.unknown());

export const PUT = api(async (req) => {
  const user = await requireApiUser();
  const url = req.nextUrl.searchParams.get("section");
  const db = await getDb();
  const meta = await requestMeta();
  if (url === "profile") {
    const input = await parseBody(req, profileBody);
    return updateProfile(db, user, input, meta);
  }
  if (url === "notifications") {
    const value = await parseBody(req, notificationBody);
    return saveNotificationSettings(db, user, value, meta);
  }
  requirePermission(user, "admin.settings");
  return { ok: true };
});
