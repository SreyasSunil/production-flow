import { and, asc, count, eq, inArray, ne, sql } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import type { AuthUser } from "@/lib/auth";
import { branches, crewLevels, designations, employeeVisas, employees, visaTypes } from "@/server/db/schema";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { writeAudit } from "@/server/events";
import type { BranchRow, CrewLevelRow, VisaTypeRow } from "@/lib/types";

/*
 * Crew setup: branches, hierarchy levels and visa types. Managed by admins with `admin.taxonomy`.
 * In-use records are switched off rather than deleted, so history and existing crew stay intact.
 */

type RequestMeta = { ip?: string | null; userAgent?: string | null };

async function assertUniqueName<T extends { id: unknown; name: unknown }>(
  db: AppDatabase,
  table: typeof branches | typeof crewLevels | typeof visaTypes,
  name: string,
  label: string,
  exceptId?: string,
) {
  const rows = await db
    .select({ id: table.id })
    .from(table)
    .where(and(sql`lower(${table.name}) = lower(${name})`, exceptId ? ne(table.id, exceptId) : undefined))
    .limit(1);
  if (rows.length) throw new ConflictError(`There is already a ${label} called "${name}".`);
}

/* ------------------------------- Branches ------------------------------- */

export async function listBranches(db: AppDatabase): Promise<BranchRow[]> {
  const rows = await db
    .select({
      id: branches.id,
      name: branches.name,
      code: branches.code,
      country: branches.country,
      timezone: branches.timezone,
      color: branches.color,
      isActive: branches.isActive,
      employeeCount: count(employees.id),
    })
    .from(branches)
    .leftJoin(employees, eq(employees.branchId, branches.id))
    .groupBy(branches.id)
    .orderBy(asc(branches.name));
  return rows.map((row) => ({ ...row, employeeCount: Number(row.employeeCount) }));
}

type BranchInput = { name: string; code: string; country?: string | null; timezone?: string; color?: string; isActive?: boolean };

export async function createBranch(db: AppDatabase, actor: AuthUser, input: BranchInput, meta: RequestMeta = {}) {
  await assertUniqueName(db, branches, input.name, "branch");
  const code = input.code.toUpperCase();
  const clash = await db.select({ id: branches.id }).from(branches).where(eq(branches.code, code)).limit(1);
  if (clash.length) throw new ConflictError(`The code ${code} is already used by another branch.`);
  const [row] = await db
    .insert(branches)
    .values({
      name: input.name,
      code,
      country: input.country ?? null,
      timezone: input.timezone ?? "Asia/Dubai",
      color: input.color ?? "#0ea5e9",
      isActive: input.isActive ?? true,
    })
    .returning();
  await writeAudit(db, {
    actorId: actor.id,
    action: "branch.created",
    entityType: "branch",
    entityId: row.id,
    summary: `Created branch ${row.name}.`,
    after: row,
    ...meta,
  });
  return row;
}

export async function updateBranch(
  db: AppDatabase,
  actor: AuthUser,
  id: string,
  patch: Partial<BranchInput>,
  meta: RequestMeta = {},
) {
  const [current] = await db.select().from(branches).where(eq(branches.id, id)).limit(1);
  if (!current) throw new NotFoundError("Branch not found.");
  if (patch.name) await assertUniqueName(db, branches, patch.name, "branch", id);
  const code = patch.code ? patch.code.toUpperCase() : current.code;
  if (code !== current.code) {
    const clash = await db.select({ id: branches.id }).from(branches).where(eq(branches.code, code)).limit(1);
    if (clash.length) throw new ConflictError(`The code ${code} is already used by another branch.`);
  }
  const [row] = await db
    .update(branches)
    .set({
      name: patch.name ?? current.name,
      code,
      country: patch.country !== undefined ? patch.country : current.country,
      timezone: patch.timezone ?? current.timezone,
      color: patch.color ?? current.color,
      isActive: patch.isActive ?? current.isActive,
    })
    .where(eq(branches.id, id))
    .returning();
  await writeAudit(db, {
    actorId: actor.id,
    action: "branch.updated",
    entityType: "branch",
    entityId: id,
    summary: `Updated branch ${current.name}.`,
    before: current,
    after: row,
    ...meta,
  });
  return row;
}

export async function deleteBranch(db: AppDatabase, actor: AuthUser, id: string, meta: RequestMeta = {}) {
  const [current] = await db.select().from(branches).where(eq(branches.id, id)).limit(1);
  if (!current) throw new NotFoundError("Branch not found.");
  const [usage] = await db.select({ total: count() }).from(employees).where(eq(employees.branchId, id));
  if (Number(usage?.total ?? 0) > 0) {
    throw new ConflictError(
      `${current.name} still has ${usage.total} crew member${Number(usage.total) === 1 ? "" : "s"}. Move them to another branch, or switch the branch off instead.`,
    );
  }
  await db.delete(branches).where(eq(branches.id, id));
  await writeAudit(db, {
    actorId: actor.id,
    action: "branch.deleted",
    entityType: "branch",
    entityId: id,
    summary: `Deleted branch ${current.name}.`,
    before: current,
    ...meta,
  });
  return { ok: true };
}

/* ------------------------------- Levels ------------------------------- */

export async function listLevels(db: AppDatabase): Promise<CrewLevelRow[]> {
  const rows = await db
    .select({
      id: crewLevels.id,
      name: crewLevels.name,
      rank: crewLevels.rank,
      color: crewLevels.color,
      description: crewLevels.description,
      designationCount: count(designations.id),
    })
    .from(crewLevels)
    .leftJoin(designations, eq(designations.levelId, crewLevels.id))
    .groupBy(crewLevels.id)
    .orderBy(asc(crewLevels.rank), asc(crewLevels.name));
  return rows.map((row) => ({ ...row, designationCount: Number(row.designationCount) }));
}

type LevelInput = { name: string; color?: string; description?: string | null };

export async function createLevel(db: AppDatabase, actor: AuthUser, input: LevelInput, meta: RequestMeta = {}) {
  await assertUniqueName(db, crewLevels, input.name, "level");
  // New levels go to the bottom (least senior); the admin drags them into place afterwards.
  const [last] = await db.select({ rank: sql<number>`coalesce(max(${crewLevels.rank}), 0)` }).from(crewLevels);
  const [row] = await db
    .insert(crewLevels)
    .values({
      name: input.name,
      rank: Number(last?.rank ?? 0) + 10,
      color: input.color ?? "#64748b",
      description: input.description ?? null,
    })
    .returning();
  await writeAudit(db, {
    actorId: actor.id,
    action: "level.created",
    entityType: "level",
    entityId: row.id,
    summary: `Created hierarchy level ${row.name}.`,
    after: row,
    ...meta,
  });
  return row;
}

export async function updateLevel(
  db: AppDatabase,
  actor: AuthUser,
  id: string,
  patch: Partial<LevelInput>,
  meta: RequestMeta = {},
) {
  const [current] = await db.select().from(crewLevels).where(eq(crewLevels.id, id)).limit(1);
  if (!current) throw new NotFoundError("Level not found.");
  if (patch.name) await assertUniqueName(db, crewLevels, patch.name, "level", id);
  const [row] = await db
    .update(crewLevels)
    .set({
      name: patch.name ?? current.name,
      color: patch.color ?? current.color,
      description: patch.description !== undefined ? patch.description : current.description,
    })
    .where(eq(crewLevels.id, id))
    .returning();
  await writeAudit(db, {
    actorId: actor.id,
    action: "level.updated",
    entityType: "level",
    entityId: id,
    summary: `Updated hierarchy level ${current.name}.`,
    before: current,
    after: row,
    ...meta,
  });
  return row;
}

/** Saves the full order, most senior first. Every level must be listed exactly once. */
export async function reorderLevels(db: AppDatabase, actor: AuthUser, orderedIds: string[], meta: RequestMeta = {}) {
  const existing = await db.select({ id: crewLevels.id, name: crewLevels.name }).from(crewLevels);
  const known = new Set(existing.map((row) => row.id));
  if (orderedIds.length !== known.size || new Set(orderedIds).size !== orderedIds.length || orderedIds.some((id) => !known.has(id))) {
    throw new ValidationError("The level list changed while you were editing. Reload and try again.");
  }
  await db.transaction(async (tx) => {
    for (const [index, id] of orderedIds.entries()) {
      await tx.update(crewLevels).set({ rank: (index + 1) * 10 }).where(eq(crewLevels.id, id));
    }
  });
  const names = new Map(existing.map((row) => [row.id, row.name]));
  await writeAudit(db, {
    actorId: actor.id,
    action: "level.reordered",
    entityType: "level",
    entityId: null,
    summary: `Reordered hierarchy levels: ${orderedIds.map((id) => names.get(id)).join(" → ")}.`,
    after: { order: orderedIds.map((id) => names.get(id)) },
    ...meta,
  });
  return { ok: true };
}

export async function deleteLevel(db: AppDatabase, actor: AuthUser, id: string, meta: RequestMeta = {}) {
  const [current] = await db.select().from(crewLevels).where(eq(crewLevels.id, id)).limit(1);
  if (!current) throw new NotFoundError("Level not found.");
  // Titles on this level simply become "no level" (FK is ON DELETE SET NULL); nobody loses their title.
  await db.delete(crewLevels).where(eq(crewLevels.id, id));
  await writeAudit(db, {
    actorId: actor.id,
    action: "level.deleted",
    entityType: "level",
    entityId: id,
    summary: `Deleted hierarchy level ${current.name}.`,
    before: current,
    ...meta,
  });
  return { ok: true };
}

/* ------------------------------- Visa types ------------------------------- */

export async function listVisaTypes(db: AppDatabase): Promise<VisaTypeRow[]> {
  const rows = await db
    .select({
      id: visaTypes.id,
      name: visaTypes.name,
      country: visaTypes.country,
      validityDays: visaTypes.validityDays,
      maxStayDays: visaTypes.maxStayDays,
      entries: visaTypes.entries,
      alertDays: visaTypes.alertDays,
      notes: visaTypes.notes,
      isActive: visaTypes.isActive,
      holderCount: count(employeeVisas.id),
    })
    .from(visaTypes)
    .leftJoin(employeeVisas, eq(employeeVisas.visaTypeId, visaTypes.id))
    .groupBy(visaTypes.id)
    .orderBy(asc(visaTypes.country), asc(visaTypes.name));
  return rows.map((row) => ({ ...row, holderCount: Number(row.holderCount) }));
}

type VisaTypeInput = {
  name: string;
  country?: string | null;
  validityDays?: number | null;
  maxStayDays?: number | null;
  entries?: "single" | "multiple";
  alertDays?: number;
  notes?: string | null;
  isActive?: boolean;
};

export async function createVisaType(db: AppDatabase, actor: AuthUser, input: VisaTypeInput, meta: RequestMeta = {}) {
  await assertUniqueName(db, visaTypes, input.name, "visa type");
  const [row] = await db
    .insert(visaTypes)
    .values({
      name: input.name,
      country: input.country ?? null,
      validityDays: input.validityDays ?? null,
      maxStayDays: input.maxStayDays ?? null,
      entries: input.entries ?? "multiple",
      alertDays: input.alertDays ?? 30,
      notes: input.notes ?? null,
      isActive: input.isActive ?? true,
    })
    .returning();
  await writeAudit(db, {
    actorId: actor.id,
    action: "visa_type.created",
    entityType: "visa_type",
    entityId: row.id,
    summary: `Created visa type ${row.name}.`,
    after: row,
    ...meta,
  });
  return row;
}

export async function updateVisaType(
  db: AppDatabase,
  actor: AuthUser,
  id: string,
  patch: Partial<VisaTypeInput>,
  meta: RequestMeta = {},
) {
  const [current] = await db.select().from(visaTypes).where(eq(visaTypes.id, id)).limit(1);
  if (!current) throw new NotFoundError("Visa type not found.");
  if (patch.name) await assertUniqueName(db, visaTypes, patch.name, "visa type", id);
  const [row] = await db
    .update(visaTypes)
    .set({
      name: patch.name ?? current.name,
      country: patch.country !== undefined ? patch.country : current.country,
      validityDays: patch.validityDays !== undefined ? patch.validityDays : current.validityDays,
      maxStayDays: patch.maxStayDays !== undefined ? patch.maxStayDays : current.maxStayDays,
      entries: patch.entries ?? current.entries,
      alertDays: patch.alertDays ?? current.alertDays,
      notes: patch.notes !== undefined ? patch.notes : current.notes,
      isActive: patch.isActive ?? current.isActive,
      updatedAt: new Date(),
    })
    .where(eq(visaTypes.id, id))
    .returning();
  await writeAudit(db, {
    actorId: actor.id,
    action: "visa_type.updated",
    entityType: "visa_type",
    entityId: id,
    summary: `Updated visa type ${current.name}.`,
    before: current,
    after: row,
    ...meta,
  });
  return row;
}

export async function deleteVisaType(db: AppDatabase, actor: AuthUser, id: string, meta: RequestMeta = {}) {
  const [current] = await db.select().from(visaTypes).where(eq(visaTypes.id, id)).limit(1);
  if (!current) throw new NotFoundError("Visa type not found.");
  const [usage] = await db.select({ total: count() }).from(employeeVisas).where(eq(employeeVisas.visaTypeId, id));
  if (Number(usage?.total ?? 0) > 0) {
    throw new ConflictError(
      `${usage.total} crew visa record${Number(usage.total) === 1 ? " uses" : "s use"} ${current.name}. Switch it off instead, so it can't be picked for new visas.`,
    );
  }
  await db.delete(visaTypes).where(eq(visaTypes.id, id));
  await writeAudit(db, {
    actorId: actor.id,
    action: "visa_type.deleted",
    entityType: "visa_type",
    entityId: id,
    summary: `Deleted visa type ${current.name}.`,
    before: current,
    ...meta,
  });
  return { ok: true };
}

/** Used by the user form: confirms every picked department/branch exists. */
export async function assertBranchesExist(db: AppDatabase, ids: string[]) {
  if (!ids.length) return;
  const rows = await db.select({ id: branches.id }).from(branches).where(inArray(branches.id, ids));
  if (rows.length !== new Set(ids).size) throw new ValidationError("One of the chosen branches no longer exists.");
}
