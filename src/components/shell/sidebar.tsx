"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronsLeft, ChevronsRight, LogOut, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { APP_NAME } from "@/lib/app-info";
import { Avatar } from "@/components/ui/controls";
import { Tooltip } from "@/components/ui/popover";
import { BrandMark } from "@/components/auth/login-form";
import { CraftedBy } from "@/components/brand";
import {
  ALL_NAV_ITEMS,
  ACCOUNT_NAV_ITEMS,
  NAV_SECTIONS,
  canSeeNav,
  type SessionUser,
} from "@/components/shell/nav-config";

export function Sidebar({
  user,
  collapsed,
  onToggle,
  mobileOpen,
  onCloseMobile,
  onSignOut,
}: {
  user: SessionUser;
  collapsed: boolean;
  onToggle: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSignOut: () => void;
}) {
  const pathname = usePathname();
  const sections = NAV_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter((item) => canSeeNav(user, item)),
  })).filter((section) => section.items.length > 0);

  const activeItem = ALL_NAV_ITEMS.find(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
  );

  return (
    <>
      {mobileOpen ? (
        <div
          className="pf-fade-in fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-sm lg:hidden"
          onClick={onCloseMobile}
          aria-hidden
        />
      ) : null}

      <aside
        className={cn(
          "pf-dark-surface fixed inset-y-0 left-0 z-50 flex h-screen flex-col border-r border-white/[0.04] bg-[#0a0f1d] text-slate-300 transition-[width,transform] duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] lg:sticky lg:top-0 lg:z-30 lg:translate-x-0",
          collapsed ? "w-[72px]" : "w-[248px]",
          mobileOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className={cn("flex h-14 items-center border-b border-white/[0.06] px-3", collapsed ? "justify-center" : "justify-between")}>
          <Link href="/calendar" className="group/brand flex items-center gap-2.5 overflow-hidden" onClick={onCloseMobile}>
            <BrandMark className="h-8 w-8 shrink-0 transition-transform duration-300 group-hover/brand:rotate-[-6deg] group-hover/brand:scale-105" />
            {!collapsed ? (
              <div className="min-w-0">
                <div className="truncate text-[13px] font-semibold tracking-tight text-white">{APP_NAME}</div>
                <div className="truncate text-[10px] text-slate-500">Crew scheduling</div>
              </div>
            ) : null}
          </Link>
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav aria-label="Main" className="pf-sidebar-scroll flex-1 overflow-y-auto px-2.5 py-4">
          <div className="flex flex-col gap-5">
            {sections.map((section) => (
              <div key={section.label}>
                {!collapsed ? (
                  <div className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                    {section.label}
                  </div>
                ) : (
                  <div className="mx-auto mb-1.5 h-px w-6 bg-white/[0.06]" />
                )}
                <div className="flex flex-col gap-0.5">
                  {section.items.map((item) => {
                    const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                    const link = (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={onCloseMobile}
                        aria-current={active ? "page" : undefined}
                        aria-label={collapsed ? item.label : undefined}
                        className={cn(
                          "group relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-all duration-200",
                          collapsed && "justify-center px-0",
                          active
                            ? "bg-white/[0.08] text-white"
                            : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-200",
                        )}
                      >
                        {active ? (
                          <span className="pf-fade-in absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full bg-gradient-to-b from-indigo-400 to-violet-500 shadow-[0_0_10px_rgba(129,140,248,0.7)]" />
                        ) : null}
                        <item.icon
                          className={cn(
                            "h-[18px] w-[18px] shrink-0 transition-all duration-200 group-hover:scale-110",
                            active ? "text-indigo-300" : "text-slate-500 group-hover:text-slate-300",
                          )}
                        />
                        {!collapsed ? <span className="truncate">{item.label}</span> : null}
                      </Link>
                    );
                    return collapsed ? (
                      <Tooltip key={item.href} label={item.label} side="right">
                        {link}
                      </Tooltip>
                    ) : (
                      link
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </nav>

        <div className="border-t border-white/[0.06] p-2.5">
          {!collapsed ? (
            <div className="mb-2 rounded-xl bg-white/[0.04] p-2.5">
              <div className="flex items-center gap-2.5">
                <Avatar name={user.name} color={user.avatarColor} size="sm" className="ring-[#0a0f1d]" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12px] font-medium text-white">{user.name}</div>
                  <div className="truncate text-[10px] text-slate-500">{user.roleName}</div>
                </div>
              </div>
            </div>
          ) : (
            <div className="mb-2 flex justify-center">
              <Tooltip label={`${user.name} · ${user.roleName}`} side="right">
                <div>
                  <Avatar name={user.name} color={user.avatarColor} size="sm" className="ring-[#0a0f1d]" />
                </div>
              </Tooltip>
            </div>
          )}
          <div className={cn("flex items-center", collapsed ? "flex-col gap-1" : "justify-between gap-1")}>
            <button
              type="button"
              onClick={onSignOut}
              className={cn(
                "flex items-center gap-2 rounded-lg px-2 py-1.5 text-[12px] text-slate-400 transition-colors hover:bg-white/5 hover:text-rose-300",
                collapsed && "w-full justify-center px-0",
              )}
            >
              <LogOut className="h-4 w-4" />
              {!collapsed ? "Sign out" : null}
            </button>
            <button
              type="button"
              onClick={onToggle}
              className={cn(
                "hidden items-center justify-center rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-white/5 hover:text-white lg:flex",
                collapsed && "w-full",
              )}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={collapsed ? "Expand sidebar  [" : "Collapse sidebar  ["}
            >
              {collapsed ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
            </button>
          </div>
          <div className="mt-1.5 border-t border-white/[0.04] pt-1.5">
            <CraftedBy collapsed={collapsed} />
          </div>
        </div>
      </aside>
    </>
  );
}

export function useActiveNavItem() {
  const pathname = usePathname();
  return {
    pathname,
    activeItem: [...ALL_NAV_ITEMS, ...ACCOUNT_NAV_ITEMS].find(
      (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
    ),
  };
}
