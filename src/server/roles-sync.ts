import { eq, inArray } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import { permissions, rolePermissions, roles, settings, users } from "@/server/db/schema";
import { DEFAULT_ROLES, LEGACY_ROLE_KEYS, PERMISSIONS, ROLE_KEYS } from "@/lib/permissions";

/**
 * Brings the database's roles and permission catalog in line with `src/lib/permissions.ts`.
 * Safe to run repeatedly (it runs on every `npm run db:migrate` and seed):
 *  - adds any permission keys that are missing;
 *  - creates missing default roles with their default permissions;
 *  - keeps Super Admin holding every permission;
 *  - moves users off legacy roles onto Higher Authority (read-only) and deletes those roles.
 * Permissions an admin has customised on HOD or Higher Authority are left untouched.
 */
export async function syncRoles(db: AppDatabase) {
  for (const permission of PERMISSIONS) {
    await db
      .insert(permissions)
      .values({
        key: permission.key,
        name: permission.name,
        group: permission.group,
        description: permission.description ?? null,
      })
      .onConflictDoUpdate({
        target: permissions.key,
        set: { name: permission.name, group: permission.group, description: permission.description ?? null },
      });
  }
  const permissionRows = await db.select({ id: permissions.id, key: permissions.key }).from(permissions);
  const permissionId = new Map(permissionRows.map((row) => [row.key, row.id]));

  const roleId: Record<string, string> = {};
  for (const role of DEFAULT_ROLES) {
    const [existing] = await db.select({ id: roles.id }).from(roles).where(eq(roles.key, role.key)).limit(1);
    if (existing) {
      await db
        .update(roles)
        .set({ name: role.name, description: role.description, rank: role.rank, isSystem: true, updatedAt: new Date() })
        .where(eq(roles.id, existing.id));
      roleId[role.key] = existing.id;
      continue;
    }
    const [created] = await db
      .insert(roles)
      .values({ key: role.key, name: role.name, description: role.description, rank: role.rank, isSystem: true })
      .returning({ id: roles.id });
    roleId[role.key] = created.id;
    const ids = role.permissions.map((key) => permissionId.get(key)).filter((id): id is string => Boolean(id));
    if (ids.length) {
      await db.insert(rolePermissions).values(ids.map((id) => ({ roleId: created.id, permissionId: id })));
    }
  }

  // Keys added in later versions go once to the default roles that include them, so an upgraded
  // HOD role gets new workflow permissions. Afterwards they're "known" and an admin's choice stands.
  const KNOWN_KEYS_SETTING = "roles.known_permission_keys";
  const [knownRow] = await db.select().from(settings).where(eq(settings.key, KNOWN_KEYS_SETTING)).limit(1);
  const known = new Set<string>(
    Array.isArray(knownRow?.value)
      ? (knownRow.value as string[])
      : PERMISSIONS.filter((permission) => !permission.since).map((permission) => permission.key),
  );
  for (const role of DEFAULT_ROLES) {
    const fresh = role.permissions.filter((key) => !known.has(key));
    const ids = fresh.map((key) => permissionId.get(key)).filter((id): id is string => Boolean(id));
    if (ids.length) {
      await db
        .insert(rolePermissions)
        .values(ids.map((id) => ({ roleId: roleId[role.key], permissionId: id })))
        .onConflictDoNothing();
    }
  }
  const allKeys = PERMISSIONS.map((permission) => permission.key);
  await db
    .insert(settings)
    .values({ key: KNOWN_KEYS_SETTING, value: allKeys })
    .onConflictDoUpdate({ target: settings.key, set: { value: allKeys, updatedAt: new Date() } });

  // Super Admin always holds the full catalog, including keys added in later versions.
  await db
    .insert(rolePermissions)
    .values(permissionRows.map((row) => ({ roleId: roleId[ROLE_KEYS.SUPER_ADMIN], permissionId: row.id })))
    .onConflictDoNothing();

  const legacy = await db
    .select({ id: roles.id, key: roles.key })
    .from(roles)
    .where(inArray(roles.key, [...LEGACY_ROLE_KEYS]));
  if (legacy.length) {
    const legacyIds = legacy.map((row) => row.id);
    await db
      .update(users)
      .set({ roleId: roleId[ROLE_KEYS.HIGHER_AUTHORITY], updatedAt: new Date() })
      .where(inArray(users.roleId, legacyIds));
    await db.delete(roles).where(inArray(roles.id, legacyIds));
  }

  return { roles: Object.keys(roleId), removedLegacyRoles: legacy.map((row) => row.key) };
}
