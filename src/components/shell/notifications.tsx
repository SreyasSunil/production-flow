"use client";

import { ListSkeleton, SkeletonRegion } from "@/components/skeletons";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck, CircleAlert, Inbox, Sparkles } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { apiFetch, queryKeys } from "@/lib/client";
import type { NotificationItem } from "@/lib/types";
import { cn } from "@/lib/utils";

function relativeTime(value: string) {
  const then = new Date(value).getTime();
  const diff = Date.now() - then;
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(value).toLocaleDateString(undefined, { day: "2-digit", month: "short" });
}

function iconFor(type: string) {
  if (type.includes("conflict")) return <CircleAlert className="h-4 w-4 text-rose-500" />;
  if (type.includes("assignment")) return <Sparkles className="h-4 w-4 text-indigo-500" />;
  return <Inbox className="h-4 w-4 text-slate-400" />;
}

export function NotificationsMenu() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [open, setOpen] = React.useState(false);

  const { data, isLoading } = useQuery({
    queryKey: queryKeys.notifications,
    queryFn: () => apiFetch<{ items: NotificationItem[]; unread: number }>("/api/notifications?limit=15"),
    refetchInterval: 60_000,
  });

  const markRead = useMutation({
    mutationFn: (payload: { all?: boolean; ids?: string[] }) =>
      apiFetch("/api/notifications/read", { method: "POST", body: payload }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.notifications }),
  });

  const items = data?.items ?? [];
  const unread = data?.unread ?? 0;

  function openItem(item: NotificationItem) {
    if (!item.readAt) markRead.mutate({ ids: [item.id] });
    setOpen(false);
    if (item.link) router.push(item.link);
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="relative flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
          aria-label="Notifications"
        >
          <Bell className="h-[18px] w-[18px]" />
          {unread > 0 ? (
            <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white ring-2 ring-white">
              {unread > 9 ? "9+" : unread}
            </span>
          ) : null}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[340px] p-0">
        <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <span className="text-[13px] font-semibold text-slate-900">Notifications</span>
            {unread > 0 ? (
              <span className="rounded-full bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-600">
                {unread} new
              </span>
            ) : null}
          </div>
          {unread > 0 ? (
            <button
              type="button"
              onClick={() => markRead.mutate({ all: true })}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 hover:text-indigo-700"
            >
              <CheckCheck className="h-3.5 w-3.5" /> Mark all
            </button>
          ) : null}
        </div>

        <div className="pf-scroll max-h-[380px] overflow-y-auto">
          {isLoading ? (
            <SkeletonRegion label="Loading notifications" className="px-3 py-3">
              <ListSkeleton rows={4} />
            </SkeletonRegion>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center gap-1.5 px-4 py-10 text-center">
              <Bell className="h-5 w-5 text-slate-300" />
              <p className="text-xs font-medium text-slate-700">You're all caught up</p>
              <p className="text-[11px] text-slate-500">Assignment changes and conflicts appear here.</p>
            </div>
          ) : (
            items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => openItem(item)}
                className={cn(
                  "flex w-full items-start gap-2.5 border-b border-slate-50 px-3.5 py-3 text-left transition-colors hover:bg-slate-50",
                  !item.readAt && "bg-indigo-50/40",
                )}
              >
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white ring-1 ring-slate-100">
                  {iconFor(item.type)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-start justify-between gap-2">
                    <span className="text-[12px] font-medium leading-snug text-slate-800">{item.title}</span>
                    <span className="shrink-0 text-[10px] text-slate-400">{relativeTime(item.createdAt)}</span>
                  </span>
                  {item.body ? (
                    <span className="mt-0.5 block line-clamp-2 text-[11px] leading-relaxed text-slate-500">
                      {item.body}
                    </span>
                  ) : null}
                </span>
              </button>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
