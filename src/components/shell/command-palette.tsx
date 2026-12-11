"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  CalendarRange,
  Command,
  CornerDownLeft,
  FolderKanban,
  Search,
  UserRound,
  Building2,
} from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/layout-bits";
import { apiFetch, queryKeys } from "@/lib/client";
import type { SearchResults } from "@/lib/types";
import { cn } from "@/lib/utils";
import { APP_NAME } from "@/lib/app-info";
import { useSession } from "@/components/shell/session";
import { ALL_NAV_ITEMS, canSeeNav } from "@/components/shell/nav-config";

function useDebounced<T>(value: T, delay = 180) {
  const [debounced, setDebounced] = React.useState(value);
  React.useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const user = useSession();
  const [term, setTerm] = React.useState("");
  const debounced = useDebounced(term.trim());
  const inputRef = React.useRef<HTMLInputElement>(null);

  const { data, isFetching } = useQuery({
    queryKey: queryKeys.search(debounced),
    queryFn: () => apiFetch<SearchResults>(`/api/search?q=${encodeURIComponent(debounced)}`),
    enabled: open && debounced.length >= 2,
    staleTime: 15_000,
  });

  React.useEffect(() => {
    if (open) {
      setTerm("");
      const timer = setTimeout(() => inputRef.current?.focus(), 60);
      return () => clearTimeout(timer);
    }
  }, [open]);

  const quickLinks = ALL_NAV_ITEMS.filter((item) => canSeeNav(user, item)).slice(0, 6);
  const hasResults =
    !!data &&
    (data.projects.length > 0 ||
      data.employees.length > 0 ||
      data.clients.length > 0 ||
      data.pages.length > 0);

  function go(href: string) {
    onOpenChange(false);
    router.push(href);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg" className="top-[18%] translate-y-0 p-0">
        <DialogTitle className="sr-only">Search {APP_NAME}</DialogTitle>
        <div className="flex items-center gap-2.5 border-b border-slate-100 px-4">
          <Search className="h-4 w-4 shrink-0 text-slate-400" />
          <input
            ref={inputRef}
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                if (data?.projects[0]) go(`/projects/${data.projects[0].id}`);
                else if (data?.employees[0]) go(`/team/${data.employees[0].id}`);
                else if (data?.pages[0]) go(data.pages[0].href);
              }
            }}
            placeholder="Search projects, team or jump to a page..."
            className="h-12 flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
          />
          {isFetching ? <Spinner /> : null}
          <kbd className="hidden rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 sm:block">
            ESC
          </kbd>
        </div>

        <div className="pf-scroll max-h-[52vh] overflow-y-auto p-2">
          {debounced.length < 2 ? (
            <div>
              <div className="px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                Jump to
              </div>
              {quickLinks.map((item) => (
                <button
                  key={item.href}
                  type="button"
                  onClick={() => go(item.href)}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-slate-700 transition-colors hover:bg-slate-100"
                >
                  <item.icon className="h-4 w-4 text-slate-400" />
                  <span className="flex-1">{item.label}</span>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-300" />
                </button>
              ))}
            </div>
          ) : !hasResults && !isFetching ? (
            <div className="px-3 py-10 text-center">
              <Search className="mx-auto mb-2 h-5 w-5 text-slate-300" />
              <p className="text-sm font-medium text-slate-700">No matches for “{term}”</p>
              <p className="mt-0.5 text-xs text-slate-500">Try a project code, team member or page.</p>
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              {data?.projects.length ? (
                <Group label="Projects">
                  {data.projects.map((project) => (
                    <ResultRow
                      key={project.id}
                      icon={<FolderKanban className="h-4 w-4 text-indigo-500" />}
                      title={project.name}
                      meta={project.projectCode}
                      onClick={() => go(`/projects/${project.id}`)}
                    />
                  ))}
                </Group>
              ) : null}
              {data?.employees.length ? (
                <Group label="Team">
                  {data.employees.map((employee) => (
                    <ResultRow
                      key={employee.id}
                      icon={<UserRound className="h-4 w-4 text-emerald-500" />}
                      title={employee.name}
                      meta={employee.designationName}
                      onClick={() => go(`/team/${employee.id}`)}
                    />
                  ))}
                </Group>
              ) : null}
              {data?.clients.length ? (
                <Group label="Clients">
                  {data.clients.map((client) => (
                    <ResultRow
                      key={client.id}
                      icon={<Building2 className="h-4 w-4 text-amber-500" />}
                      title={client.name}
                      meta="Client"
                      onClick={() => go(`/projects?q=${encodeURIComponent(client.name)}`)}
                    />
                  ))}
                </Group>
              ) : null}
              {data?.pages.length ? (
                <Group label="Pages">
                  {data.pages.map((page) => (
                    <ResultRow
                      key={page.href}
                      icon={<CalendarRange className="h-4 w-4 text-slate-400" />}
                      title={page.label}
                      meta="Page"
                      onClick={() => go(page.href)}
                    />
                  ))}
                </Group>
              ) : null}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 px-4 py-2 text-[10px] text-slate-400">
          <span className="inline-flex items-center gap-1">
            <Command className="h-3 w-3" /> K to open anywhere
          </span>
          <span className="inline-flex items-center gap-1">
            <CornerDownLeft className="h-3 w-3" /> to select
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</div>
      <div className="flex flex-col">{children}</div>
    </div>
  );
}

function ResultRow({
  icon,
  title,
  meta,
  onClick,
}: {
  icon: React.ReactNode;
  title: string;
  meta: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-slate-100",
      )}
    >
      <span className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-50 ring-1 ring-slate-100">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium text-slate-800">{title}</span>
      </span>
      <span className="shrink-0 text-[11px] text-slate-400">{meta}</span>
    </button>
  );
}
