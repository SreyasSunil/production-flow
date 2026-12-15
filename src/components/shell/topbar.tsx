"use client";

import { OPEN_SHORTCUTS_EVENT } from "@/lib/shortcuts";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  BookOpen,
  ChevronRight,
  CircleHelp,
  LogOut,
  Menu,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  UserRound,
  CalendarPlus,
  FolderPlus,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar } from "@/components/ui/controls";
import { CommandPalette } from "@/components/shell/command-palette";
import { NotificationsMenu } from "@/components/shell/notifications";
import { can, type SessionUser } from "@/components/shell/nav-config";
import { useActiveNavItem } from "@/components/shell/sidebar";
import { ThemeSegmented, ThemeToggle } from "@/components/theme";
import { APP_NAME } from "@/lib/app-info";
import { EnvBadge } from "@/components/shell/env-badge";

export function Topbar({
  user,
  onOpenMobile,
  onSignOut,
}: {
  user: SessionUser;
  onOpenMobile: () => void;
  onSignOut: () => void;
}) {
  const { activeItem } = useActiveNavItem();
  const pathname = usePathname();
  const [paletteOpen, setPaletteOpen] = React.useState(false);

  React.useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
      if (
        event.key === "/" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !(event.target instanceof HTMLInputElement) &&
        !(event.target instanceof HTMLTextAreaElement) &&
        !(event.target as HTMLElement)?.isContentEditable
      ) {
        event.preventDefault();
        setPaletteOpen(true);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const isDetail = activeItem && pathname !== activeItem.href;

  return (
    <>
      <header className="pf-glass sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-slate-200/80 px-4 sm:px-6">
        <button
          type="button"
          onClick={onOpenMobile}
          className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 lg:hidden"
          aria-label="Open navigation"
        >
          <Menu className="h-[18px] w-[18px]" />
        </button>

        <nav className="flex min-w-0 items-center gap-1.5 text-sm" aria-label="Breadcrumb">
          <Link href="/calendar" className="hidden text-slate-400 transition-colors hover:text-slate-700 sm:block">
            Calendar
          </Link>
          <ChevronRight className="hidden h-3.5 w-3.5 text-slate-300 sm:block" />
          {activeItem ? (
            <Link
              href={activeItem.href}
              aria-current={isDetail ? undefined : "page"}
              className="truncate font-medium text-slate-700 transition-colors hover:text-slate-900"
            >
              {activeItem.label}
            </Link>
          ) : (
            <span className="font-medium text-slate-700">{APP_NAME}</span>
          )}
          {isDetail ? (
            <>
              <ChevronRight className="h-3.5 w-3.5 text-slate-300" />
              <span className="truncate text-slate-400">Detail</span>
            </>
          ) : null}
          <EnvBadge className="ml-1.5" compactOnMobile />
        </nav>

        <div className="ml-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="hidden h-9 w-[240px] items-center gap-2 rounded-lg border border-slate-200 bg-white/70 px-3 text-left text-xs text-slate-400 shadow-sm transition-colors hover:border-slate-300 hover:bg-white md:flex xl:w-[280px]"
          >
            <Search className="h-3.5 w-3.5" />
            <span className="flex-1">Search everything…</span>
            <kbd className="rounded border border-slate-200 bg-slate-50 px-1 py-0.5 text-[10px] font-medium text-slate-500">
              ⌘K
            </kbd>
          </button>
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 md:hidden"
            aria-label="Search"
          >
            <Search className="h-[18px] w-[18px]" />
          </button>

          <QuickCreate user={user} />

          <ThemeToggle />

          <NotificationsMenu />

          <div className="mx-0.5 h-5 w-px bg-slate-200" />

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="flex items-center gap-2 rounded-lg p-0.5 pr-1.5 transition-colors hover:bg-slate-100"
                aria-label="Account menu"
              >
                <Avatar name={user.name} color={user.avatarColor} size="md" />
                <span className="hidden text-left lg:block">
                  <span className="block max-w-[130px] truncate text-[12px] font-medium leading-tight text-slate-800">
                    {user.name}
                  </span>
                  <span className="block text-[10px] leading-tight text-slate-400">{user.roleName}</span>
                </span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <div className="flex items-center gap-2.5 px-2.5 py-2">
                <Avatar name={user.name} color={user.avatarColor} size="md" />
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-medium text-slate-900">{user.name}</div>
                  <div className="truncate text-[11px] text-slate-500">{user.email}</div>
                </div>
              </div>
              <div className="mx-2 mb-1 rounded-md bg-slate-50 px-2 py-1 text-[10px] font-medium text-slate-500">
                {user.roleName}
                {user.designationName ? ` · ${user.designationName}` : ""}
              </div>
              <div className="px-2 pb-1.5 pt-1">
                <div className="mb-1 px-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">Theme</div>
                <ThemeSegmented />
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/profile">
                  <UserRound className="h-4 w-4 text-slate-400" /> My profile &amp; password
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/settings">
                  <Settings className="h-4 w-4 text-slate-400" /> Preferences
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/settings#notifications">
                  <Bell className="h-4 w-4 text-slate-400" /> Notifications
                </Link>
              </DropdownMenuItem>
              {can(user, "admin.users") || can(user, "admin.roles") || can(user, "admin.taxonomy") ? (
                <DropdownMenuItem asChild>
                  <Link href="/admin">
                    <ShieldCheck className="h-4 w-4 text-slate-400" /> Administration
                  </Link>
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/guide">
                  <BookOpen className="h-4 w-4 text-slate-400" /> Quick start guide
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => window.dispatchEvent(new Event(OPEN_SHORTCUTS_EVENT))}>
                <CircleHelp className="h-4 w-4 text-slate-400" /> Keyboard shortcuts
                <kbd className="ml-auto rounded border border-slate-200 px-1 font-mono text-[10px] text-slate-400">?</kbd>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem destructive onSelect={onSignOut}>
                <LogOut className="h-4 w-4" /> Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </>
  );
}

function QuickCreate({ user }: { user: SessionUser }) {
  const items: Array<{ href: string; label: string; icon: React.ReactNode; show: boolean }> = [
    {
      href: "/team?new=1",
      label: "Add crew member",
      icon: <UserRound className="h-4 w-4 text-emerald-500" />,
      show: can(user, "employees.create"),
    },
    {
      href: "/projects?new=1",
      label: "New project",
      icon: <FolderPlus className="h-4 w-4 text-indigo-500" />,
      show: can(user, "projects.create"),
    },
    {
      href: "/calendar?new=1",
      label: "Schedule someone",
      icon: <CalendarPlus className="h-4 w-4 text-sky-500" />,
      show: can(user, "assignments.create"),
    },
  ].filter((item) => item.show);

  if (!items.length) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-2.5 text-xs font-medium text-white shadow-sm transition-all hover:bg-slate-800 active:scale-[0.97] dark:bg-gradient-to-br dark:from-indigo-500 dark:to-violet-600 dark:shadow-[0_6px_18px_-8px_rgba(99,102,241,0.8)] dark:hover:brightness-110 sm:px-3"
        >
          <Plus className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Create</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuLabel>Quick create</DropdownMenuLabel>
        {items.map((item) => (
          <DropdownMenuItem key={item.href} asChild>
            <Link href={item.href}>
              {item.icon}
              {item.label}
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
