import type { LucideIcon } from "lucide-react";
import {
  CalendarRange,
  FolderKanban,
  LayoutGrid,
  Plane,
  Users,
  History,
  Settings,
  BookOpen,
  ShieldCheck,
  UserRound,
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
        description: "See who is on which project, day by day.",
      },
      {
        href: "/board",
        label: "Status board",
        icon: LayoutGrid,
        permission: "employees.view",
        description: "Everyone's code for every day — jobs, WH, OFF, travel and visa days.",
      },
      {
        href: "/projects",
        label: "Projects",
        icon: FolderKanban,
        permission: "projects.view",
        description: "Projects, dates and their allocated crew.",
      },
      {
        href: "/team",
        label: "Crew",
        icon: Users,
        permission: "employees.view",
        description: "Everyone you schedule, from managers to technicians.",
      },
      {
        href: "/travel",
        label: "Travel",
        icon: Plane,
        permission: "employees.view",
        description: "Trips abroad, arrivals, departures and visa days left.",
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
        description: "How to add your team, create a project and schedule people.",
      },
      {
        href: "/settings",
        label: "Settings",
        icon: Settings,
        description: "Notifications, workspace defaults and shortcuts.",
      },
    ],
  },
];

export const ALL_NAV_ITEMS = NAV_SECTIONS.flatMap((section) => section.items);

/** Pages reached from the account menu rather than the sidebar; listed so the top bar can title them. */
export const ACCOUNT_NAV_ITEMS: NavItem[] = [
  {
    href: "/profile",
    label: "My profile",
    icon: UserRound,
    description: "Your details, password and signed-in devices.",
  },
  {
    href: "/admin",
    label: "Administration",
    icon: ShieldCheck,
    anyPermission: ["admin.users", "admin.roles", "admin.taxonomy"],
    description: "People, roles and permissions.",
  },
];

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
