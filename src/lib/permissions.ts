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

  { key: "employees.view", name: "View team", group: "People" },
  { key: "employees.create", name: "Add team members", group: "People" },
  { key: "employees.update", name: "Edit team members", group: "People" },
  { key: "employees.delete", name: "Deactivate team members", group: "People" },
  { key: "availability.view", name: "View availability", group: "People" },
  { key: "availability.manage", name: "Manage availability & leave", group: "People" },

  { key: "calendar.view", name: "View production calendar", group: "Calendar" },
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
  SUPER_ADMIN: "super_admin",
  MANAGEMENT: "management",
  PROJECT_MANAGER: "project_manager",
  PRODUCTION_MANAGER: "production_manager",
  PRODUCTION_COORDINATOR: "production_coordinator",
  PROJECT_COORDINATOR: "project_coordinator",
} as const;

export type RoleKey = (typeof ROLE_KEYS)[keyof typeof ROLE_KEYS];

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
    description: "Full system control, including users, roles and workspace settings.",
    rank: 1,
    permissions: ALL_PERMISSION_KEYS,
  },
  {
    key: "management",
    name: "Management",
    description: "All projects, scheduling, resources, analytics and reports.",
    rank: 10,
    permissions: [
      "projects.view",
      "projects.create",
      "projects.update",
      "projects.delete",
      "projects.archive",
      "assignments.view",
      "assignments.create",
      "assignments.update",
      "assignments.delete",
      "assignments.override_conflicts",
      "employees.view",
      "employees.create",
      "employees.update",
      "employees.delete",
      "availability.view",
      "availability.manage",
      "calendar.view",
      "calendar.manage",
      "history.view",
      "history.view_all",
      "analytics.view",
      "exports.run",
    ],
  },
  {
    key: "project_manager",
    name: "Project Manager",
    description: "Manages the projects they own or are staffed on.",
    rank: 20,
    permissions: [
      "projects.view",
      "projects.create",
      "projects.update",
      "projects.archive",
      "assignments.view",
      "assignments.create",
      "assignments.update",
      "assignments.delete",
      "assignments.override_conflicts",
      "employees.view",
      "availability.view",
      "availability.manage",
      "calendar.view",
      "calendar.manage",
      "history.view",
      "analytics.view",
      "exports.run",
    ],
  },
  {
    key: "production_manager",
    name: "Production Manager",
    description: "Runs production staffing and scheduling on assigned projects.",
    rank: 30,
    permissions: [
      "projects.view",
      "assignments.view",
      "assignments.create",
      "assignments.update",
      "assignments.delete",
      "employees.view",
      "availability.view",
      "availability.manage",
      "calendar.view",
      "calendar.manage",
      "history.view",
      "analytics.view",
      "exports.run",
    ],
  },
  {
    key: "production_coordinator",
    name: "Production Coordinator",
    description: "Coordinates production schedules and team availability on assigned projects.",
    rank: 40,
    permissions: [
      "projects.view",
      "assignments.view",
      "assignments.create",
      "assignments.update",
      "assignments.delete",
      "employees.view",
      "availability.view",
      "availability.manage",
      "calendar.view",
      "calendar.manage",
      "history.view",
      "exports.run",
    ],
  },
  {
    key: "project_coordinator",
    name: "Project Coordinator",
    description: "Coordinates assigned projects with read access to schedules and history.",
    rank: 50,
    permissions: [
      "projects.view",
      "assignments.view",
      "employees.view",
      "availability.view",
      "calendar.view",
      "history.view",
      "analytics.view",
      "exports.run",
    ],
  },
];

export function hasPermission(permissions: readonly string[], key: string) {
  return permissions.includes(key);
}

export function hasAnyPermission(permissions: readonly string[], keys: readonly string[]) {
  return keys.some((key) => permissions.includes(key));
}

export function isGlobalRole(roleKey: string) {
  return roleKey === ROLE_KEYS.SUPER_ADMIN || roleKey === ROLE_KEYS.MANAGEMENT;
}
