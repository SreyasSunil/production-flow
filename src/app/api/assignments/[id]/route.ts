import { z } from "zod";
import { api, parseBody, requireApiPermission, type RouteContext } from "@/lib/api";
import { assignmentUpdateSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { assertProjectAccess } from "@/server/authz";
import { cancelAssignment, getAssignment, updateAssignment } from "@/server/services/assignments";
import { ValidationError } from "@/lib/errors";

export const GET = api(async (_req, ctx: RouteContext) => {
  const user = await requireApiPermission("assignments.view");
  const { id } = await ctx.params;
  const db = await getDb();
  const assignment = await getAssignment(db, id);
  await assertProjectAccess(db, user, assignment.projectId, "view");
  return assignment;
});

export const PATCH = api(async (req, ctx: RouteContext) => {
  const user = await requireApiPermission("assignments.update");
  const { id } = await ctx.params;
  const patch = await parseBody(req, assignmentUpdateSchema);
  const db = await getDb();
  const meta = await requestMeta();
  return updateAssignment(db, user, id, patch, meta);
});

export const DELETE = api(async (req, ctx: RouteContext) => {
  const user = await requireApiPermission("assignments.delete");
  const { id } = await ctx.params;
  const { reason } = await parseBody(req, z.object({ reason: z.string().trim().min(5).max(1000) }));
  const db = await getDb();
  const meta = await requestMeta();
  if (!reason) throw new ValidationError("Explain why this assignment is being cancelled.");
  return cancelAssignment(db, user, id, reason, meta);
});
