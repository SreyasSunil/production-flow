"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ACCOUNT_NAV_ITEMS, ALL_NAV_ITEMS, canSeeNav } from "@/components/shell/nav-config";
import type { SessionUser } from "@/components/shell/nav-config";
import {
  GO_TO,
  OPEN_SHORTCUTS_EVENT,
  SHORTCUT_GROUPS,
  clearSequence,
  isDialogOpen,
  isPlainKey,
  isTypingTarget,
  markSequencePending,
} from "@/lib/shortcuts";

const SEQUENCE_MS = 1200;

/** Global shortcuts ("?" for help, "g" + letter to jump to a page) and the help dialog. */
export function ShortcutsLayer({ user }: { user: SessionUser }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);

  // Only pages this person can open; "g a" does nothing for someone without Administration.
  const allowed = React.useMemo(() => {
    const hrefs = new Set(
      [...ALL_NAV_ITEMS, ...ACCOUNT_NAV_ITEMS].filter((item) => canSeeNav(user, item)).map((item) => item.href),
    );
    return GO_TO.filter((item) => hrefs.has(item.href));
  }, [user]);

  React.useEffect(() => {
    let waiting = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stopWaiting = () => {
      waiting = false;
      clearSequence();
      if (timer) clearTimeout(timer);
    };

    function onKeyDown(event: KeyboardEvent) {
      if (!isPlainKey(event) || isTypingTarget(event.target)) return;
      // Some keyboard layouts report "?" only through the physical key, so accept Shift + the slash key too.
      if (event.key === "?" || (event.shiftKey && event.code === "Slash")) {
        event.preventDefault();
        stopWaiting();
        setOpen((value) => !value);
        return;
      }
      if (isDialogOpen()) return;
      if (waiting) {
        const target = allowed.find((item) => item.key === event.key.toLowerCase());
        stopWaiting();
        if (target) {
          event.preventDefault();
          event.stopImmediatePropagation();
          router.push(target.href);
        }
        return;
      }
      if (event.key === "g") {
        waiting = true;
        markSequencePending(SEQUENCE_MS);
        timer = setTimeout(stopWaiting, SEQUENCE_MS);
      }
    }
    const onOpen = () => setOpen(true);
    // Capture phase, so the second key of "g" + letter is handled here before any page shortcut.
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener(OPEN_SHORTCUTS_EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener(OPEN_SHORTCUTS_EVENT, onOpen);
      stopWaiting();
    };
  }, [allowed, router]);

  const groups = SHORTCUT_GROUPS.map((group) =>
    group.title === "Go to a page"
      ? { ...group, shortcuts: allowed.map((item) => ({ keys: ["g", item.key], label: item.label })) }
      : group,
  );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription>Press ? at any time to see this list. Shortcuts don&rsquo;t fire while you&rsquo;re typing in a box.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <ShortcutList groups={groups} />
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

export function ShortcutList({ groups }: { groups: typeof SHORTCUT_GROUPS }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      {groups.map((group) => (
        <section key={group.title} className={group.title === "Status board" ? "sm:col-span-2" : undefined}>
          <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">{group.title}</h3>
          <dl className={group.title === "Status board" ? "grid gap-x-6 gap-y-1.5 sm:grid-cols-2" : "grid gap-1.5"}>
            {group.shortcuts.map((shortcut) => (
              <div key={shortcut.label} className="flex items-center justify-between gap-3">
                <dt className="text-[12px] text-slate-600">{shortcut.label}</dt>
                <dd className="flex shrink-0 items-center gap-1">
                  {shortcut.keys.map((key, index) => (
                    <React.Fragment key={key}>
                      {index > 0 && shortcut.keys[0] === "g" ? <span className="text-[10px] text-slate-400">then</span> : null}
                      <kbd className="min-w-6 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-center font-mono text-[11px] font-semibold text-slate-700 shadow-sm">
                        {key}
                      </kbd>
                    </React.Fragment>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
