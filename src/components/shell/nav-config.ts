import type { LucideIcon } from "lucide-react";
import {
  CalendarRange,
  FolderKanban,
  Users,
  History,
  Settings,
  BookOpen,
} from "lucide-react";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  roleName: string;
  roleKey: string;
  permissions: string[];
  avatarColor: string;
  employeeName: string | null;
  designationName: string | null;
  isGlobal: boolean;
};

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  permission?: string;
  anyPermission?: string[];
  description: string;
};

export type NavSection = { label: string; items: NavItem[] };

/**
 * Deliberately small: calendar first, projects and team next, history for
 * accountability, settings last. Administration and analytics remain
 * available by URL and from the account menu for admins.
 */
export const NAV_SECTIONS: NavSection[] = [
  {
    label: "Schedule",
    items: [
      {
        href: "/calendar",
        label: "Calendar",
        icon: CalendarRange,
        permission: "calendar.view",
        description: "See who is on which production, day by day.",
      },
      {
        href: "/projects",
        label: "Projects",
        icon: FolderKanban,
        permission: "projects.view",
        description: "Productions, dates and their allocated team.",
      },
      {
        href: "/team",
        label: "Team",
        icon: Users,
        permission: "employees.view",
        description: "Managers, production managers and coordinators.",
      },
    ],
  },
  {
    label: "Records",
    items: [
      {
        href: "/history",
        label: "History",
        icon: History,
        permission: "history.view",
        description: "Every scheduling change, recorded permanently.",
      },
    ],
  },
  {
    label: "Workspace",
    items: [
      {
        href: "/guide",
        label: "Quick start",
        icon: BookOpen,
        description: "How to add your team, create a production and schedule people.",
      },
      {
        href: "/settings",
        label: "Settings",
        icon: Settings,
        description: "Your profile, password and notifications.",
      },
    ],
  },
];

export const ALL_NAV_ITEMS = NAV_SECTIONS.flatMap((section) => section.items);

export function canSeeNav(user: SessionUser, item: NavItem) {
  if (item.anyPermission) return item.anyPermission.some((key) => user.permissions.includes(key));
  if (item.permission) return user.permissions.includes(item.permission);
  return true;
}

export function can(user: SessionUser, permission: string) {
  return user.permissions.includes(permission);
}

export function canAny(user: SessionUser, permissions: string[]) {
  return permissions.some((key) => user.permissions.includes(key));
}
