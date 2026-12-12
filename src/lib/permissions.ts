export type PermissionGroup =
  | "Projects"
  | "Assignments"
  | "People"
  | "Calendar"
  | "History"
  | "Analytics"
  | "Administration";

export type PermissionDefinition = {
  key: string;
  name: string;
  group: PermissionGroup;
  description?: string;
  /**
   * Version that added the key. On upgrade, syncRoles grants it once to the default roles that
   * should have it, without touching permissions an admin has already customised.
   */
  since?: string;
};

export const PERMISSIONS: PermissionDefinition[] = [
  { key: "projects.view", name: "View projects", group: "Projects" },
  { key: "projects.create", name: "Create projects", group: "Projects" },
  { key: "projects.update", name: "Edit projects", group: "Projects" },
  { key: "projects.delete", name: "Delete projects", group: "Projects" },
  { key: "projects.archive", name: "Archive projects", group: "Projects" },

  { key: "assignments.view", name: "View assignments", group: "Assignments" },
  { key: "assignments.create", name: "Create assignments", group: "Assignments" },
  { key: "assignments.update", name: "Edit assignments", group: "Assignments" },
  { key: "assignments.delete", name: "Cancel assignments", group: "Assignments" },
  {
    key: "assignments.override_conflicts",
    name: "Override scheduling conflicts",
    group: "Assignments",
    description: "Allocate personnel despite blocking conflicts, with a written justification.",
  },

  { key: "employees.view", name: "View crew", group: "People" },
  { key: "employees.create", name: "Add crew members", group: "People" },
  { key: "employees.update", name: "Edit crew members", group: "People" },
  { key: "employees.delete", name: "Deactivate crew members", group: "People" },
  {
    key: "employees.view_sensitive",
    name: "Open ID, visa and passport files",
    group: "People",
    description: "Shows the OneDrive links to document and visa scans. Dates stay visible without it.",
  },
  {
    key: "board.update",
    name: "Update the crew status board",
    group: "People",
    description: "Type codes such as WH, OFF or SICK onto the board for the crew they look after.",
    since: "2.2.0",
  },
  {
    key: "travel.manage",
    name: "Manage travel and trips",
    group: "People",
    description: "Add and change trips abroad, which count days against each crew member's visa.",
    since: "2.2.0",
  },
  { key: "availability.view", name: "View availability", group: "People" },
  { key: "availability.manage", name: "Manage availability & leave", group: "People" },

  { key: "calendar.view", name: "View crew calendar", group: "Calendar" },
  { key: "calendar.manage", name: "Drag & drop scheduling", group: "Calendar" },

  { key: "history.view", name: "View assignment history", group: "History" },
  { key: "history.view_all", name: "View all users' history", group: "History" },

  { key: "analytics.view", name: "View analytics & reports", group: "Analytics" },
  { key: "exports.run", name: "Export data", group: "Analytics" },

  { key: "admin.users", name: "Manage users", group: "Administration" },
  { key: "admin.roles", name: "Manage roles & permissions", group: "Administration" },
  { key: "admin.taxonomy", name: "Manage departments, roles & skills", group: "Administration" },
  { key: "admin.settings", name: "Manage workspace settings", group: "Administration" },
];

export const ALL_PERMISSION_KEYS = PERMISSIONS.map((p) => p.key);

export const ROLE_KEYS = {
  /** Full control, and the only role that manages access (users, roles, settings). */
  SUPER_ADMIN: "super_admin",
  /** Head of Department: runs crew, projects, allocations and reporting. No access control. */
  HOD: "hod",
  /** Higher authorities: read-only monitoring of schedules, workload and reports. */
  HIGHER_AUTHORITY: "higher_authority",
} as const;

export type RoleKey = (typeof ROLE_KEYS)[keyof typeof ROLE_KEYS];

/** Roles from earlier versions. `syncRoles` moves their users to Higher Authority and removes them. */
export const LEGACY_ROLE_KEYS = [
  "management",
  "project_manager",
  "production_manager",
  "production_coordinator",
  "project_coordinator",
] as const;

const WORKFLOW_PERMISSIONS = PERMISSIONS.map((p) => p.key).filter((key) => !key.startsWith("admin."));

const VIEW_PERMISSIONS = [
  "projects.view",
  "assignments.view",
  "employees.view",
  "availability.view",
  "calendar.view",
  "history.view",
  "history.view_all",
  "analytics.view",
  "exports.run",
];

export const DEFAULT_ROLES: Array<{
  key: RoleKey;
  name: string;
  description: string;
  rank: number;
  permissions: string[];
}> = [
  {
    key: "super_admin",
    name: "Super Admin",
    description: "Full control of the app, including users, roles and workspace settings.",
    rank: 1,
    permissions: ALL_PERMISSION_KEYS,
  },
  {
    key: "hod",
    name: "Head of Department",
    description:
      "Creates and manages crew, projects, allocations and replacements, and monitors utilisation. No access control.",
    rank: 10,
    permissions: WORKFLOW_PERMISSIONS,
  },
  {
    key: "higher_authority",
    name: "Higher Authority",
    description: "Read-only monitoring of schedules, workload, history and reports.",
    rank: 20,
    permissions: VIEW_PERMISSIONS,
  },
];

export function hasPermission(permissions: readonly string[], key: string) {
  return permissions.includes(key);
}

export function hasAnyPermission(permissions: readonly string[], keys: readonly string[]) {
  return keys.some((key) => permissions.includes(key));
}

/** Every login role oversees the whole department, so all of them see every project. */
export function isGlobalRole(roleKey: string) {
  return (Object.values(ROLE_KEYS) as string[]).includes(roleKey);
}
