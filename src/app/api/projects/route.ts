import { api, parseBody, parseSearchParams, requireApiPermission } from "@/lib/api";
import { projectCreateSchema, projectFilterSchema } from "@/lib/validation";
import { getDb } from "@/server/db/client";
import { requestMeta } from "@/lib/auth";
import { createProject, listProjects } from "@/server/services/projects";

export const GET = api(async (req) => {
  const user = await requireApiPermission("projects.view");
  const filters = parseSearchParams(req, projectFilterSchema);
  const db = await getDb();
  return listProjects(db, user, filters);
});

export const POST = api(async (req) => {
  const user = await requireApiPermission("projects.create");
  const input = await parseBody(req, projectCreateSchema);
  const db = await getDb();
  const meta = await requestMeta();
  return createProject(db, user, input, meta);
});
