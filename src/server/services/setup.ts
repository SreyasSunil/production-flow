import { eq, sql } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import { roles, settings, users } from "@/server/db/schema";
import { ConflictError } from "@/lib/errors";
import { hashPassword } from "@/lib/password";
import { ROLE_KEYS } from "@/lib/permissions";
import { syncRoles } from "@/server/roles-sync";
import { writeAudit } from "@/server/events";
import { DEFAULT_WORKSPACE_SETTINGS } from "@/server/services/settings";

type RequestMeta = { ip?: string | null; userAgent?: string | null };

/** A brand-new workspace (typically Live on its first deploy) has no users yet. */
export async function isSetupNeeded(db: AppDatabase) {
  const rows = await db.select({ id: users.id }).from(users).limit(1);
  return rows.length === 0;
}

/**
 * Creates the first Super Admin and names the organisation. Live never runs the seed script,
 * so this is the only way in — and it closes itself the moment one user exists, so nobody can
 * use it later to create a second admin.
 */
export async function runFirstRunSetup(
  db: AppDatabase,
  input: { companyName: string; name: string; email: string; password: string },
  meta: RequestMeta = {},
) {
  // Roles normally exist after `db:migrate`; making sure here keeps setup safe on any fresh database.
  await syncRoles(db);

  return db.transaction(async (tx) => {
    // Serialise concurrent attempts so two browsers can't both become "the first admin".
    await tx.execute(sql`SELECT pg_advisory_xact_lock(727274)`);
    const existing = await tx.select({ id: users.id }).from(users).limit(1);
    if (existing.length) throw new ConflictError("This workspace is already set up. Sign in instead.");

    const [superAdmin] = await tx
      .select({ id: roles.id })
      .from(roles)
      .where(eq(roles.key, ROLE_KEYS.SUPER_ADMIN))
      .limit(1);
    if (!superAdmin) throw new Error("Super Admin role is missing — run the database migration first.");

    const [admin] = await tx
      .insert(users)
      .values({
        name: input.name,
        email: input.email.toLowerCase(),
        passwordHash: hashPassword(input.password),
        roleId: superAdmin.id,
        isActive: true,
        passwordChangedAt: new Date(),
      })
      .returning({ id: users.id });

    await tx
      .insert(settings)
      .values({
        key: "workspace",
        value: { ...DEFAULT_WORKSPACE_SETTINGS, companyName: input.companyName },
        updatedById: admin.id,
      })
      .onConflictDoUpdate({
        target: settings.key,
        set: { value: { ...DEFAULT_WORKSPACE_SETTINGS, companyName: input.companyName }, updatedById: admin.id },
      });

    await writeAudit(tx as unknown as AppDatabase, {
      actorId: admin.id,
      action: "workspace.initialized",
      entityType: "workspace",
      entityId: null,
      summary: `Workspace "${input.companyName}" set up by ${input.email.toLowerCase()}.`,
      ...meta,
    });
    return { userId: admin.id };
  });
}
