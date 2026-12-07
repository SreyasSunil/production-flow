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
import { SessionProvider } from "@/components/shell/session";
import { ALL_NAV_ITEMS, canSeeNav, type SessionUser } from "@/components/shell/nav-config";

const MOBILE_NAV = ["/calendar", "/projects", "/team", "/history"];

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
        <div className="flex min-h-screen bg-canvas">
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
            <main id="main" className="mx-auto w-full max-w-[1600px] flex-1 px-4 pb-24 pt-5 sm:px-6 lg:px-8 lg:pb-10">
              {children}
            </main>
          </div>
        </div>

        <nav className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-slate-200 bg-white/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
          {mobileItems.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] font-medium transition-colors",
                  active ? "text-indigo-600" : "text-slate-500",
                )}
              >
                <item.icon className="h-[18px] w-[18px]" />
                {item.label.split(" ")[0]}
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] font-medium text-slate-500"
          >
            <Menu className="h-[18px] w-[18px]" />
            More
          </button>
        </nav>
      </TooltipProvider>
    </SessionProvider>
  );
}
