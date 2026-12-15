/*
 * Keyboard shortcuts. One list feeds the "?" help dialog and the Settings page, so what is shown
 * is always what works. The handlers live where the action is (app shell, top bar, status board).
 */

export type Shortcut = { keys: string[]; label: string };
export type ShortcutGroup = { title: string; shortcuts: Shortcut[] };

/** "g" then a letter jumps to a page. Only pages the signed-in person can open are used. */
export const GO_TO: Array<{ key: string; href: string; label: string }> = [
  { key: "c", href: "/calendar", label: "Calendar" },
  { key: "b", href: "/board", label: "Status board" },
  { key: "p", href: "/projects", label: "Projects" },
  { key: "r", href: "/team", label: "Crew" },
  { key: "t", href: "/travel", label: "Travel" },
  { key: "h", href: "/history", label: "History" },
  { key: "s", href: "/settings", label: "Settings" },
  { key: "a", href: "/admin", label: "Administration" },
  { key: "m", href: "/profile", label: "My profile" },
];

export const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    title: "Anywhere",
    shortcuts: [
      { keys: ["?"], label: "Show these shortcuts" },
      { keys: ["Ctrl", "K"], label: "Open search" },
      { keys: ["/"], label: "Search from anywhere" },
      { keys: ["["], label: "Collapse or expand the menu" },
      { keys: ["Esc"], label: "Close a dialog, search or selection" },
    ],
  },
  {
    title: "Go to a page",
    shortcuts: GO_TO.map((item) => ({ keys: ["g", item.key], label: item.label })),
  },
  {
    title: "Status board",
    shortcuts: [
      { keys: ["←", "↑", "→", "↓"], label: "Move around the days (picks a day if none is picked)" },
      { keys: ["Shift", "Arrow"], label: "Stretch the selection over more days or people" },
      { keys: ["1 – 9"], label: "Set the numbered code on the picked days" },
      { keys: ["Del"], label: "Clear typed codes on the picked days" },
      { keys: [","], label: "Previous month" },
      { keys: ["."], label: "Next month" },
      { keys: ["t"], label: "Back to this month" },
      { keys: ["l"], label: "Switch between people as rows and as columns" },
      { keys: ["f"], label: "Find crew (search box)" },
      { keys: ["z"], label: "Full screen on or off (Esc also leaves)" },
    ],
  },
];

/** Event the top bar's "Keyboard shortcuts" menu item sends to open the help dialog. */
export const OPEN_SHORTCUTS_EVENT = "crewflow:open-shortcuts";

/** Shortcuts never fire while someone is typing in a field. */
export function isTypingTarget(target: EventTarget | null) {
  const element = target as HTMLElement | null;
  if (!element) return false;
  const tag = element.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || element.isContentEditable;
}

/** True when a modal dialog is open; page shortcuts stand down so keys go to the dialog. */
export function isDialogOpen() {
  return Boolean(document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]'));
}

let sequenceUntil = 0;

/** Set by the app shell while it waits for the second key of "g" + letter. */
export function markSequencePending(ms: number) {
  sequenceUntil = Date.now() + ms;
}

export function clearSequence() {
  sequenceUntil = 0;
}

/** Page shortcuts ignore the key that completes a "g" + letter jump. */
export function isSequencePending() {
  return Date.now() < sequenceUntil;
}

/** A plain key press, without Ctrl, Cmd or Alt (Shift is allowed, as "?" needs it). */
export function isPlainKey(event: KeyboardEvent) {
  return !event.ctrlKey && !event.metaKey && !event.altKey;
}
