"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Menu } from "lucide-react";
import { TooltipProvider } from "@/components/ui/popover";
import { apiFetch } from "@/lib/client";
import { cn } from "@/lib/utils";
import { Sidebar } from "@/components/shell/sidebar";
import { Topbar } from "@/components/shell/topbar";
import { ShortcutsLayer } from "@/components/shell/shortcuts-layer";
import { SessionProvider } from "@/components/shell/session";
import { ALL_NAV_ITEMS, canSeeNav, type SessionUser } from "@/components/shell/nav-config";

const MOBILE_NAV = ["/calendar", "/board", "/team", "/travel"];

export function AppShell({ user, children }: { user: SessionUser; children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);

  React.useEffect(() => {
    try {
      if (window.localStorage.getItem("pf_sidebar_collapsed") === "1") setCollapsed(true);
    } catch {
      /* ignore */
    }
  }, []);

  React.useEffect(() => {
    try {
      window.localStorage.setItem("pf_sidebar_collapsed", collapsed ? "1" : "0");
    } catch {
      /* ignore */
    }
  }, [collapsed]);

  React.useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  // "[" collapses or expands the sidebar (ignored while typing).
  React.useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "[" || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target?.isContentEditable) return;
      setCollapsed((value) => !value);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  async function signOut() {
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
    } catch {
      /* ignore */
    }
    router.replace("/login");
    router.refresh();
  }

  const mobileItems = ALL_NAV_ITEMS.filter(
    (item) => MOBILE_NAV.includes(item.href) && canSeeNav(user, item),
  );

  return (
    <SessionProvider user={user}>
      <TooltipProvider delayDuration={200}>
        <ShortcutsLayer user={user} />
        <a href="#main" className="pf-skip-link">
          Skip to content
        </a>
        <div className="flex min-h-screen">
          <Sidebar
            user={user}
            collapsed={collapsed}
            onToggle={() => setCollapsed((value) => !value)}
            mobileOpen={mobileOpen}
            onCloseMobile={() => setMobileOpen(false)}
            onSignOut={signOut}
          />
          <div className="flex min-w-0 flex-1 flex-col">
            <Topbar user={user} onOpenMobile={() => setMobileOpen(true)} onSignOut={signOut} />
            <main
              id="main"
              tabIndex={-1}
              className="mx-auto w-full max-w-[1600px] flex-1 px-4 pb-24 pt-5 outline-none sm:px-6 lg:px-8 lg:pb-10"
            >
              {/* Keyed by path so each page eases in on navigation. */}
              <div key={pathname} className="pf-page-enter">
                {children}
              </div>
            </main>
          </div>
        </div>

        <nav
          aria-label="Primary"
          className="pf-glass fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-slate-200/80 px-2 pb-[env(safe-area-inset-bottom)] lg:hidden"
        >
          {mobileItems.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] font-medium transition-colors",
                  active ? "text-indigo-600 dark:text-indigo-300" : "text-slate-500",
                )}
              >
                <span
                  className={cn(
                    "absolute top-0 h-0.5 w-8 rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all duration-300",
                    active ? "opacity-100" : "scale-x-0 opacity-0",
                  )}
                />
                <item.icon className={cn("h-[18px] w-[18px] transition-transform duration-200", active && "-translate-y-px")} />
                {item.label.split(" ")[0]}
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] font-medium text-slate-500"
            aria-label="Open full menu"
          >
            <Menu className="h-[18px] w-[18px]" />
            More
          </button>
        </nav>
      </TooltipProvider>
    </SessionProvider>
  );
}
