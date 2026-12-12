export type ProjectStatus =
  | "tentative"
  | "confirmed"
  | "planning"
  | "in_preparation"
  | "in_production"
  | "live"
  | "completed"
  | "cancelled"
  | "on_hold";

export type Priority = "low" | "medium" | "high" | "critical";

export type AssignmentStatus =
  | "tentative"
  | "planned"
  | "confirmed"
  | "active"
  | "completed"
  | "cancelled";

export type ChangeType =
  | "created"
  | "updated"
  | "dates_changed"
  | "extended"
  | "shortened"
  | "role_changed"
  | "reassigned"
  | "cancelled"
  | "restored"
  | "status_changed"
  | "notes_updated";

export type EmployeeStatus = "active" | "on_leave" | "inactive";

export type ProjectType =
  | "corporate"
  | "concert"
  | "festival"
  | "conference"
  | "exhibition"
  | "broadcast"
  | "theatre"
  | "sports"
  | "worship"
  | "activation"
  | "other";

type Meta = {
  label: string;
  badge: string;
  dot: string;
  bar: string;
  soft: string;
  hex: string;
};

export const PROJECT_STATUS_META: Record<ProjectStatus, Meta> = {
  tentative: {
    label: "Tentative",
    badge: "bg-slate-100 text-slate-700 ring-slate-200",
    dot: "bg-slate-400",
    bar: "bg-slate-400",
    soft: "bg-slate-500/10 text-slate-700 border-slate-300",
    hex: "#94a3b8",
  },
  confirmed: {
    label: "Confirmed",
    badge: "bg-sky-50 text-sky-700 ring-sky-200",
    dot: "bg-sky-500",
    bar: "bg-sky-500",
    soft: "bg-sky-500/10 text-sky-800 border-sky-300",
    hex: "#0ea5e9",
  },
  planning: {
    label: "Planning",
    badge: "bg-violet-50 text-violet-700 ring-violet-200",
    dot: "bg-violet-500",
    bar: "bg-violet-500",
    soft: "bg-violet-500/10 text-violet-800 border-violet-300",
    hex: "#8b5cf6",
  },
  in_preparation: {
    label: "In Preparation",
    badge: "bg-amber-50 text-amber-700 ring-amber-200",
    dot: "bg-amber-500",
    bar: "bg-amber-500",
    soft: "bg-amber-500/10 text-amber-800 border-amber-300",
    hex: "#f59e0b",
  },
  in_production: {
    label: "In Production",
    badge: "bg-orange-50 text-orange-700 ring-orange-200",
    dot: "bg-orange-500",
    bar: "bg-orange-500",
    soft: "bg-orange-500/10 text-orange-800 border-orange-300",
    hex: "#f97316",
  },
  live: {
    label: "Live",
    badge: "bg-rose-50 text-rose-700 ring-rose-200",
    dot: "bg-rose-500",
    bar: "bg-rose-500",
    soft: "bg-rose-500/10 text-rose-800 border-rose-300",
    hex: "#e11d48",
  },
  completed: {
    label: "Completed",
    badge: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    dot: "bg-emerald-500",
    bar: "bg-emerald-500",
    soft: "bg-emerald-500/10 text-emerald-800 border-emerald-300",
    hex: "#10b981",
  },
  cancelled: {
    label: "Cancelled",
    badge: "bg-zinc-100 text-zinc-600 ring-zinc-200",
    dot: "bg-zinc-400",
    bar: "bg-zinc-400",
    soft: "bg-zinc-500/10 text-zinc-600 border-zinc-300",
    hex: "#a1a1aa",
  },
  on_hold: {
    label: "On Hold",
    badge: "bg-yellow-50 text-yellow-700 ring-yellow-200",
    dot: "bg-yellow-500",
    bar: "bg-yellow-500",
    soft: "bg-yellow-500/10 text-yellow-800 border-yellow-300",
    hex: "#eab308",
  },
};

export const PRIORITY_META: Record<Priority, Meta> = {
  low: {
    label: "Low",
    badge: "bg-slate-100 text-slate-600 ring-slate-200",
    dot: "bg-slate-400",
    bar: "bg-slate-400",
    soft: "bg-slate-500/10 text-slate-600 border-slate-300",
    hex: "#94a3b8",
  },
  medium: {
    label: "Medium",
    badge: "bg-blue-50 text-blue-700 ring-blue-200",
    dot: "bg-blue-500",
    bar: "bg-blue-500",
    soft: "bg-blue-500/10 text-blue-700 border-blue-300",
    hex: "#3b82f6",
  },
  high: {
    label: "High",
    badge: "bg-amber-50 text-amber-700 ring-amber-200",
    dot: "bg-amber-500",
    bar: "bg-amber-500",
    soft: "bg-amber-500/10 text-amber-700 border-amber-300",
    hex: "#f59e0b",
  },
  critical: {
    label: "Critical",
    badge: "bg-red-50 text-red-700 ring-red-200",
    dot: "bg-red-500",
    bar: "bg-red-500",
    soft: "bg-red-500/10 text-red-700 border-red-300",
    hex: "#ef4444",
  },
};

export const ASSIGNMENT_STATUS_META: Record<AssignmentStatus, Meta> = {
  tentative: {
    label: "Tentative",
    badge: "bg-slate-100 text-slate-600 ring-slate-200",
    dot: "bg-slate-400",
    bar: "bg-slate-400",
    soft: "bg-slate-500/10 text-slate-700 border-slate-300",
    hex: "#94a3b8",
  },
  planned: {
    label: "Planned",
    badge: "bg-sky-50 text-sky-700 ring-sky-200",
    dot: "bg-sky-500",
    bar: "bg-sky-500",
    soft: "bg-sky-500/10 text-sky-700 border-sky-300",
    hex: "#0ea5e9",
  },
  confirmed: {
    label: "Confirmed",
    badge: "bg-indigo-50 text-indigo-700 ring-indigo-200",
    dot: "bg-indigo-500",
    bar: "bg-indigo-500",
    soft: "bg-indigo-500/10 text-indigo-700 border-indigo-300",
    hex: "#6366f1",
  },
  active: {
    label: "Active",
    badge: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    dot: "bg-emerald-500",
    bar: "bg-emerald-500",
    soft: "bg-emerald-500/10 text-emerald-700 border-emerald-300",
    hex: "#10b981",
  },
  completed: {
    label: "Completed",
    badge: "bg-zinc-100 text-zinc-600 ring-zinc-200",
    dot: "bg-zinc-400",
    bar: "bg-zinc-400",
    soft: "bg-zinc-500/10 text-zinc-600 border-zinc-300",
    hex: "#a1a1aa",
  },
  cancelled: {
    label: "Cancelled",
    badge: "bg-rose-50 text-rose-600 ring-rose-200",
    dot: "bg-rose-400",
    bar: "bg-rose-400",
    soft: "bg-rose-500/10 text-rose-600 border-rose-300",
    hex: "#fb7185",
  },
};

export const CHANGE_TYPE_META: Record<ChangeType, { label: string; badge: string; hex: string }> = {
  created: { label: "Created", badge: "bg-emerald-50 text-emerald-700 ring-emerald-200", hex: "#10b981" },
  updated: { label: "Updated", badge: "bg-sky-50 text-sky-700 ring-sky-200", hex: "#0ea5e9" },
  dates_changed: { label: "Dates changed", badge: "bg-amber-50 text-amber-700 ring-amber-200", hex: "#f59e0b" },
  extended: { label: "Extended", badge: "bg-amber-50 text-amber-700 ring-amber-200", hex: "#f59e0b" },
  shortened: { label: "Shortened", badge: "bg-orange-50 text-orange-700 ring-orange-200", hex: "#f97316" },
  role_changed: { label: "Role changed", badge: "bg-violet-50 text-violet-700 ring-violet-200", hex: "#8b5cf6" },
  reassigned: { label: "Reassigned", badge: "bg-pink-50 text-pink-700 ring-pink-200", hex: "#ec4899" },
  cancelled: { label: "Cancelled", badge: "bg-rose-50 text-rose-700 ring-rose-200", hex: "#e11d48" },
  restored: { label: "Restored", badge: "bg-emerald-50 text-emerald-700 ring-emerald-200", hex: "#10b981" },
  status_changed: { label: "Status changed", badge: "bg-blue-50 text-blue-700 ring-blue-200", hex: "#3b82f6" },
  notes_updated: { label: "Notes updated", badge: "bg-slate-100 text-slate-700 ring-slate-200", hex: "#64748b" },
};

export const EMPLOYEE_STATUS_META: Record<EmployeeStatus, Meta> = {
  active: {
    label: "Active",
    badge: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    dot: "bg-emerald-500",
    bar: "bg-emerald-500",
    soft: "bg-emerald-500/10 text-emerald-700 border-emerald-300",
    hex: "#10b981",
  },
  on_leave: {
    label: "On leave",
    badge: "bg-amber-50 text-amber-700 ring-amber-200",
    dot: "bg-amber-500",
    bar: "bg-amber-500",
    soft: "bg-amber-500/10 text-amber-700 border-amber-300",
    hex: "#f59e0b",
  },
  inactive: {
    label: "Inactive",
    badge: "bg-zinc-100 text-zinc-600 ring-zinc-200",
    dot: "bg-zinc-400",
    bar: "bg-zinc-400",
    soft: "bg-zinc-500/10 text-zinc-600 border-zinc-300",
    hex: "#a1a1aa",
  },
};

export const PROJECT_TYPE_LABELS: Record<ProjectType, string> = {
  corporate: "Corporate",
  concert: "Concert",
  festival: "Festival",
  conference: "Conference",
  exhibition: "Exhibition",
  broadcast: "Broadcast",
  theatre: "Theatre",
  sports: "Sports",
  worship: "Worship",
  activation: "Brand Activation",
  other: "Other",
};

export const DESIGNATION_CATEGORY_LABELS: Record<string, string> = {
  management: "Management",
  production: "Production",
  technical: "Technical",
  operations: "Operations",
  creative: "Creative",
};

export const EMPLOYMENT_TYPE_LABELS: Record<string, string> = {
  full_time: "Full time",
  part_time: "Part time",
  contract: "Contract",
  freelance: "Freelance",
};

export const CREW_TYPE_LABELS: Record<string, string> = {
  staff: "Staff",
  freelancer: "Freelancer",
  mission_visa: "Mission visa",
  other: "Other",
};
export const CREW_TYPES = Object.keys(CREW_TYPE_LABELS);

export const VISA_ENTRY_LABELS: Record<string, string> = {
  single: "Single entry",
  multiple: "Multiple entry",
};

export const MILESTONE_PHASE_META: Record<string, { label: string; color: string }> = {
  load_in: { label: "Load-in", color: "#0ea5e9" },
  setup: { label: "Setup", color: "#8b5cf6" },
  rehearsal: { label: "Rehearsal", color: "#f59e0b" },
  show: { label: "Show", color: "#e11d48" },
  strike: { label: "Strike", color: "#f97316" },
  load_out: { label: "Load-out", color: "#64748b" },
  custom: { label: "Milestone", color: "#10b981" },
};

export const AVAILABILITY_TYPE_LABELS: Record<string, string> = {
  leave: "Leave",
  training: "Training",
  unavailable: "Unavailable",
  travel: "Travel",
  partial: "Partial",
};

export const DOCUMENT_TYPE_LABELS: Record<string, string> = {
  emirates_id: "Emirates ID",
  visa: "Visa",
  passport: "Passport",
  labour_card: "Labour card",
  driving_licence: "Driving licence",
  licence: "Licence",
  certification: "Certification",
  other: "Other document",
};
export const DOCUMENT_TYPES = Object.keys(DOCUMENT_TYPE_LABELS);
/** Visas now have their own records with admin-defined rules; "visa" documents stay readable for older data only. */
export const NEW_DOCUMENT_TYPES = DOCUMENT_TYPES.filter((type) => type !== "visa");
/** Identity & residency documents; the rest are licences and certifications. */
export const IDENTITY_DOCUMENT_TYPES = ["emirates_id", "visa", "passport", "labour_card"];
/** Documents expiring within this many days are flagged. */
export const DOCUMENT_EXPIRY_WARNING_DAYS = 60;

export const ASSIGNMENT_STATUSES = Object.keys(ASSIGNMENT_STATUS_META) as AssignmentStatus[];
export const PROJECT_STATUSES = Object.keys(PROJECT_STATUS_META) as ProjectStatus[];
export const PRIORITIES = Object.keys(PRIORITY_META) as Priority[];
export const CHANGE_TYPES = Object.keys(CHANGE_TYPE_META) as ChangeType[];
export const PROJECT_TYPES = Object.keys(PROJECT_TYPE_LABELS) as ProjectType[];

export const ROLE_COLOR_FALLBACK = ["#6366f1", "#0ea5e9", "#8b5cf6", "#f59e0b", "#10b981", "#ec4899", "#14b8a6", "#f97316"];

export function colorForIndex(index: number) {
  return ROLE_COLOR_FALLBACK[index % ROLE_COLOR_FALLBACK.length];
}

/** What each kind of board code counts as in the board's daily totals. */
export const LEGEND_CATEGORY_LABELS: Record<string, string> = {
  work: "On a job",
  warehouse: "In the warehouse",
  off: "Off / rest",
  leave: "Leave / vacation",
  sick: "Sick",
  travel: "Travelling / abroad",
  other: "Other",
};

export const LEGEND_CATEGORIES = Object.keys(LEGEND_CATEGORY_LABELS) as Array<
  "work" | "warehouse" | "off" | "leave" | "sick" | "travel" | "other"
>;

/** Starting board codes. Migration 0005 adds the same set; seed re-adds them after a reset. */
export const DEFAULT_LEGENDS = [
  { code: "WH", name: "Warehouse", color: "#0ea5e9", category: "warehouse", systemKey: null, sortOrder: 10 },
  { code: "OFF", name: "Day off", color: "#94a3b8", category: "off", systemKey: null, sortOrder: 20 },
  { code: "REST", name: "Rest day", color: "#a3a3a3", category: "off", systemKey: null, sortOrder: 30 },
  { code: "SICK", name: "Sick", color: "#dc2626", category: "sick", systemKey: null, sortOrder: 40 },
  { code: "LEAVE", name: "Leave", color: "#f59e0b", category: "leave", systemKey: "leave", sortOrder: 50 },
  { code: "VACATION", name: "Vacation", color: "#d97706", category: "leave", systemKey: null, sortOrder: 60 },
  { code: "TRAINING", name: "Training", color: "#8b5cf6", category: "other", systemKey: "training", sortOrder: 70 },
  { code: "N/A", name: "Unavailable", color: "#475569", category: "other", systemKey: "unavailable", sortOrder: 80 },
  { code: "TRAVEL", name: "Travelling", color: "#14b8a6", category: "travel", systemKey: "travel", sortOrder: 90 },
  { code: "ARRIVING", name: "Arriving", color: "#0d9488", category: "travel", systemKey: "arriving", sortOrder: 100 },
  { code: "RETURN", name: "Returning", color: "#0f766e", category: "travel", systemKey: "return", sortOrder: 110 },
] as const;
