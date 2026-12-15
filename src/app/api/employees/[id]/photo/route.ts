import { z } from "zod";
import { api, parseBody, requireApiPermission, type RouteContext } from "@/lib/api";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { getEmployeePhoto, setEmployeePhoto } from "@/server/services/employees";

const photoSchema = z.object({ photo: z.string().min(1).max(400_000) });

export const GET = api(async (_req, ctx: RouteContext) => {
  const user = await requireApiPermission("employees.view");
  const { id } = await ctx.params;
  const db = await getDb();
  const { contentType, bytes } = await getEmployeePhoto(db, user, id);
  // The address carries ?v=<update time>, so a cached copy is never stale. "private" keeps shared
  // caches (a proxy or tunnel) from holding a picture that needs a sign-in to see.
  return new Response(new Uint8Array(bytes), {
    headers: { "Content-Type": contentType, "Cache-Control": "private, max-age=31536000, immutable" },
  });
});

export const PUT = api(async (req, ctx: RouteContext) => {
  const user = await requireApiPermission("employees.update");
  const { id } = await ctx.params;
  const { photo } = await parseBody(req, photoSchema);
  const db = await getDb();
  return setEmployeePhoto(db, user, id, photo, await requestMeta());
});

export const DELETE = api(async (_req, ctx: RouteContext) => {
  const user = await requireApiPermission("employees.update");
  const { id } = await ctx.params;
  const db = await getDb();
  return setEmployeePhoto(db, user, id, null, await requestMeta());
});
