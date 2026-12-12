import { z } from "zod";
import {
  ASSIGNMENT_STATUSES,
  PRIORITIES,
  PROJECT_STATUSES,
  PROJECT_TYPES,
  CHANGE_TYPES,
  CREW_TYPES,
  DOCUMENT_TYPES,
} from "@/lib/constants";

export const dateOnly = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use the YYYY-MM-DD format.");

const nullableText = (max = 4000) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => (value === "" || value === undefined ? null : value));

const optionalDate = dateOnly
  .nullish()
  .transform((value) => (value === "" || value === undefined ? null : value));

/**
 * A link to the scan in OneDrive or SharePoint. Only https links are accepted, so nothing like
 * javascript: or file: can be stored and later opened from the app.
 */
export const documentLink = z
  .string()
  .trim()
  .max(1000)
  .nullish()
  .transform((value) => (value ? value : null))
  .refine((value) => {
    if (!value) return true;
    try {
      return new URL(value).protocol === "https:";
    } catch {
      return false;
    }
  }, "Paste the full https:// link from OneDrive.");

export const idSchema = z.string().uuid();
export const idParam = z.object({ id: idSchema });

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
  q: z.string().trim().max(120).optional(),
});

export const loginSchema = z.object({
  email: z.email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
  remember: z.boolean().optional(),
});

/** One password rule for every form: first-run setup, new users, admin reset and "change my password". */
export const newPasswordSchema = z
  .string()
  .min(10, "Use at least 10 characters.")
  .max(128, "Use at most 128 characters.")
  .regex(/[A-Za-z]/, "Include at least one letter.")
  .regex(/[0-9]/, "Include at least one number.");

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Enter your current password."),
  newPassword: newPasswordSchema,
});

export const adminResetPasswordSchema = z.object({
  password: newPasswordSchema,
  requireChange: z.boolean().default(true),
  signOutEverywhere: z.boolean().default(true),
});

export const firstRunSetupSchema = z.object({
  companyName: z.string().trim().min(2, "Enter your organisation's name.").max(120),
  name: z.string().trim().min(2, "Enter your name.").max(160),
  email: z.email("Enter a valid email address."),
  password: newPasswordSchema,
});

export const profileSchema = z.object({
  name: z.string().trim().min(2).max(160),
  email: z.email(),
});

/* ------------------------------- People ------------------------------- */

export const employeeCreateSchema = z.object({
  firstName: z.string().trim().min(1, "First name is required.").max(80),
  lastName: z.string().trim().min(1, "Last name is required.").max(80),
  email: z.email("Enter a valid email address."),
  phone: nullableText(40),
  designationId: idSchema,
  departmentId: idSchema,
  branchId: z.string({ error: "Choose a branch." }).uuid("Choose a branch."),
  crewType: z.enum(CREW_TYPES as [string, ...string[]]).default("staff"),
  status: z.enum(["active", "on_leave", "inactive"]).default("active"),
  employmentType: z.enum(["full_time", "part_time", "contract", "freelance"]).default("full_time"),
  weeklyCapacityHours: z.coerce.number().int().min(0).max(168).default(40),
  location: nullableText(120),
  timezone: z.string().trim().max(64).default("UTC"),
  hireDate: optionalDate,
  avatarColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#6366f1"),
  notes: nullableText(),
  nationality: nullableText(80),
  dateOfBirth: optionalDate,
  emergencyContactName: nullableText(120),
  emergencyContactPhone: nullableText(40),
  skillIds: z.array(idSchema).max(40).optional(),
});

export const employeeUpdateSchema = employeeCreateSchema.partial().extend({
  employeeCode: z.string().trim().min(1).max(24).optional(),
});

export const availabilityCreateSchema = z
  .object({
    employeeId: idSchema,
    startDate: dateOnly,
    endDate: dateOnly,
    type: z.enum(["leave", "training", "unavailable", "travel", "partial"]).default("leave"),
    status: z.enum(["pending", "approved", "declined"]).default("approved"),
    reason: nullableText(500),
  })
  .refine((value) => value.startDate <= value.endDate, {
    message: "End date must be on or after the start date.",
    path: ["endDate"],
  });

const documentBaseSchema = z.object({
  type: z.enum(DOCUMENT_TYPES as [string, ...string[]]),
  title: nullableText(160),
  link: documentLink,
  issuedOn: optionalDate,
  expiresOn: optionalDate,
  notes: nullableText(1000),
});
const issuedBeforeExpiry = (value: { issuedOn?: string | null; expiresOn?: string | null }) =>
  !value.issuedOn || !value.expiresOn || value.issuedOn <= value.expiresOn;

export const documentCreateSchema = documentBaseSchema.refine(issuedBeforeExpiry, {
  message: "Expiry must be on or after the issue date.",
  path: ["expiresOn"],
});
export const documentUpdateSchema = documentBaseSchema.partial().refine(issuedBeforeExpiry, {
  message: "Expiry must be on or after the issue date.",
  path: ["expiresOn"],
});

const assetBaseSchema = z.object({
  name: z.string().trim().min(1, "Name the asset.").max(160),
  assetTag: nullableText(80),
  issuedOn: optionalDate,
  returnedOn: optionalDate,
  condition: nullableText(120),
  notes: nullableText(1000),
});
const issuedBeforeReturn = (value: { issuedOn?: string | null; returnedOn?: string | null }) =>
  !value.issuedOn || !value.returnedOn || value.issuedOn <= value.returnedOn;

export const assetCreateSchema = assetBaseSchema.refine(issuedBeforeReturn, {
  message: "Return date must be on or after the issue date.",
  path: ["returnedOn"],
});
export const assetUpdateSchema = assetBaseSchema.partial().refine(issuedBeforeReturn, {
  message: "Return date must be on or after the issue date.",
  path: ["returnedOn"],
});

/* ------------------------------ Projects ------------------------------ */

/** Short code for the status board, e.g. GITEX. Empty means "use the project code". */
const boardCode = z
  .string()
  .trim()
  .max(16, "Keep the board code to 16 characters.")
  .regex(/^[A-Za-z0-9][A-Za-z0-9 &/._-]*$/, "Use letters, numbers and simple symbols.")
  .or(z.literal(""))
  .nullish()
  .transform((value) => (value ? value.toUpperCase() : null));

export const projectCreateSchema = z
  .object({
    name: z.string().trim().min(2, "Project name is required.").max(200),
    projectCode: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9][A-Za-z0-9-_]{1,31}$/, "Use 2–32 letters, numbers, dash or underscore.")
      .optional(),
    clientId: idSchema.nullish(),
    venueId: idSchema.nullish(),
    projectType: z.enum(PROJECT_TYPES as [string, ...string[]]).default("corporate"),
    status: z.enum(PROJECT_STATUSES as [string, ...string[]]).default("tentative"),
    priority: z.enum(PRIORITIES as [string, ...string[]]).default("medium"),
    description: nullableText(4000),
    notes: nullableText(4000),
    startDate: dateOnly,
    endDate: dateOnly,
    loadInDate: optionalDate,
    setupDate: optionalDate,
    rehearsalDate: optionalDate,
    showDate: optionalDate,
    strikeDate: optionalDate,
    loadOutDate: optionalDate,
    timezone: z.string().trim().max(64).default("UTC"),
    color: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .nullish(),
    boardCode: boardCode,
    country: nullableText(80),
    staffingRequirements: z
      .array(
        z.object({
          designationId: idSchema,
          requiredCount: z.coerce.number().int().min(0).max(200),
          notes: nullableText(300),
        }),
      )
      .max(30)
      .optional(),
  })
  .refine((value) => value.startDate <= value.endDate, {
    message: "Project end date must be on or after the start date.",
    path: ["endDate"],
  });

export const projectUpdateSchema = z.object({
  name: z.string().trim().min(2).max(200).optional(),
  projectCode: z.string().trim().min(2).max(32).optional(),
  clientId: idSchema.nullish(),
  venueId: idSchema.nullish(),
  projectType: z.enum(PROJECT_TYPES as [string, ...string[]]).optional(),
  status: z.enum(PROJECT_STATUSES as [string, ...string[]]).optional(),
  priority: z.enum(PRIORITIES as [string, ...string[]]).optional(),
  description: nullableText(4000),
  notes: nullableText(4000),
  startDate: dateOnly.optional(),
  endDate: dateOnly.optional(),
  loadInDate: optionalDate,
  setupDate: optionalDate,
  rehearsalDate: optionalDate,
  showDate: optionalDate,
  strikeDate: optionalDate,
  loadOutDate: optionalDate,
  timezone: z.string().trim().max(64).optional(),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .nullish(),
  boardCode: boardCode,
  country: nullableText(80),
  staffingRequirements: z
    .array(
      z.object({
        designationId: idSchema,
        requiredCount: z.coerce.number().int().min(0).max(200),
        notes: nullableText(300),
      }),
    )
    .max(30)
    .optional(),
});

export const duplicateProjectSchema = z.object({
  name: z.string().trim().min(2).max(200).optional(),
  projectCode: z.string().trim().min(2).max(32).optional(),
  includeAssignments: z.boolean().default(false),
  shiftDays: z.coerce.number().int().min(0).max(365).default(0),
});

const milestoneBaseSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: nullableText(1000),
  phase: z
    .enum(["load_in", "setup", "rehearsal", "show", "strike", "load_out", "custom"])
    .default("custom"),
  status: z.enum(["pending", "in_progress", "completed", "at_risk", "cancelled"]).default("pending"),
  startAt: z.string().min(10),
  endAt: z.string().min(10).nullish(),
  allDay: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(999).optional(),
});

export const milestoneCreateSchema = milestoneBaseSchema.refine(
  (value) => !value.endAt || value.endAt >= value.startAt,
  { message: "End must be after start.", path: ["endAt"] },
);

export const milestoneUpdateSchema = milestoneBaseSchema.partial();

/* ----------------------------- Assignments ---------------------------- */

export const assignmentCreateSchema = z
  .object({
    projectId: idSchema,
    employeeId: idSchema,
    designationId: idSchema,
    startDate: dateOnly,
    endDate: dateOnly,
    status: z.enum(ASSIGNMENT_STATUSES as [string, ...string[]]).default("planned"),
    isLead: z.boolean().default(false),
    notes: nullableText(2000),
    reason: nullableText(1000),
    overrideConflicts: z.boolean().default(false),
    overrideReason: nullableText(1000),
  })
  .refine((value) => value.startDate <= value.endDate, {
    message: "Assignment end date must be on or after the start date.",
    path: ["endDate"],
  })
  .refine((value) => !value.overrideConflicts || (value.overrideReason?.trim().length ?? 0) >= 10, {
    message: "An override requires a justification of at least 10 characters.",
    path: ["overrideReason"],
  });

export const assignmentUpdateSchema = z.object({
  employeeId: idSchema.optional(),
  designationId: idSchema.optional(),
  startDate: dateOnly.optional(),
  endDate: dateOnly.optional(),
  status: z.enum(ASSIGNMENT_STATUSES as [string, ...string[]]).optional(),
  isLead: z.boolean().optional(),
  notes: nullableText(2000),
  reason: nullableText(1000),
  overrideConflicts: z.boolean().optional(),
  overrideReason: nullableText(1000),
  expectedVersion: z.coerce.number().int().min(1).optional(),
});

export const assignmentBulkSchema = z
  .object({
    projectId: idSchema,
    employeeIds: z.array(idSchema).min(1).max(100),
    designationId: idSchema,
    startDate: dateOnly,
    endDate: dateOnly,
    status: z.enum(ASSIGNMENT_STATUSES as [string, ...string[]]).default("planned"),
    notes: nullableText(2000),
    overrideConflicts: z.boolean().default(false),
    overrideReason: nullableText(1000),
  })
  .refine((value) => value.startDate <= value.endDate, {
    message: "End date must be on or after the start date.",
    path: ["endDate"],
  });

export const assignmentReplaceSchema = z.object({
  employeeId: idSchema,
  reason: z.string().trim().min(5, "Explain the replacement.").max(1000),
  overrideConflicts: z.boolean().default(false),
  overrideReason: nullableText(1000),
});

export const conflictCheckSchema = z.object({
  projectId: idSchema,
  employeeId: idSchema,
  startDate: dateOnly,
  endDate: dateOnly,
  excludeAssignmentId: idSchema.optional(),
});

export const historyFilterSchema = z.object({
  employeeId: idSchema.optional(),
  projectId: idSchema.optional(),
  roleId: idSchema.optional(),
  userId: idSchema.optional(),
  changeType: z.enum(CHANGE_TYPES as [string, ...string[]]).optional(),
  from: dateOnly.optional(),
  to: dateOnly.optional(),
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(30),
});

/* ------------------------------ Calendar ------------------------------ */

export const calendarQuerySchema = z.object({
  from: dateOnly,
  to: dateOnly,
  view: z.enum(["day", "week", "month", "year", "timeline", "resources"]).default("month"),
  statuses: z.string().optional(),
  projectIds: z.string().optional(),
  employeeIds: z.string().optional(),
  designationIds: z.string().optional(),
  departmentIds: z.string().optional(),
  includeArchived: z.coerce.boolean().default(false),
});

/* ------------------------------- Admin -------------------------------- */

/** null = all departments / branches; a list = only those (at least one). */
const scopeList = z.array(idSchema).min(1, "Pick at least one, or choose All.").max(100).nullable();

export const userCreateSchema = z.object({
  name: z.string().trim().min(2).max(160),
  email: z.email(),
  password: newPasswordSchema,
  roleId: idSchema,
  employeeId: idSchema.nullish(),
  isActive: z.boolean().default(true),
  requireChange: z.boolean().default(true),
  departmentIds: scopeList.default(null),
  branchIds: scopeList.default(null),
});

export const userUpdateSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  roleId: idSchema.optional(),
  employeeId: idSchema.nullish(),
  isActive: z.boolean().optional(),
  departmentIds: scopeList.optional(),
  branchIds: scopeList.optional(),
});

export const rolePermissionsSchema = z.object({
  permissionKeys: z.array(z.string().max(80)).max(100),
});

export const departmentSchema = z.object({
  name: z.string().trim().min(2).max(120),
  code: z.string().trim().min(2).max(16),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  description: nullableText(500),
});

export const designationSchema = z.object({
  name: z.string().trim().min(2).max(120),
  category: z.enum(["management", "production", "technical", "operations", "creative"]),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  description: nullableText(500),
  isManagerial: z.boolean().default(false),
  departmentId: idSchema.nullish(),
  levelId: idSchema.nullish(),
});

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Pick a colour.");

export const branchSchema = z.object({
  name: z.string().trim().min(2, "Enter a branch name.").max(120),
  code: z.string().trim().min(2, "Enter a short code, e.g. KSA.").max(16),
  country: nullableText(80),
  timezone: z.string().trim().min(1).max(64).default("Asia/Dubai"),
  color: hexColor.default("#0ea5e9"),
  isActive: z.boolean().default(true),
});

export const levelSchema = z.object({
  name: z.string().trim().min(2, "Enter a level name.").max(80),
  color: hexColor.default("#64748b"),
  description: nullableText(500),
});

export const levelOrderSchema = z.object({ orderedIds: z.array(idSchema).min(1).max(100) });

const optionalDays = z.coerce.number().int().min(1).max(3650).nullish().transform((value) => value ?? null);

export const visaTypeSchema = z.object({
  name: z.string().trim().min(2, "Enter a visa name.").max(120),
  country: nullableText(80),
  validityDays: optionalDays,
  maxStayDays: optionalDays,
  entries: z.enum(["single", "multiple"]).default("multiple"),
  alertDays: z.coerce.number().int().min(1).max(365).default(30),
  allowedDays: optionalDays,
  stayWarnDays: z.coerce.number().int().min(0).max(365).default(10),
  notes: nullableText(1000),
  isActive: z.boolean().default(true),
});

export const legendSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, "Enter a short code, e.g. WH.")
    .max(16, "Keep the code to 16 characters.")
    .regex(/^[A-Za-z0-9][A-Za-z0-9 &/._-]*$/, "Use letters, numbers and simple symbols."),
  name: z.string().trim().min(2, "Describe what the code means.").max(80),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#64748b"),
  category: z.enum(["work", "warehouse", "off", "leave", "sick", "travel", "other"]).default("other"),
  isActive: z.boolean().default(true),
});

export const boardQuerySchema = z.object({
  from: dateOnly,
  to: dateOnly,
  q: z.string().trim().max(100).optional(),
  departmentId: idSchema.optional(),
  branchId: idSchema.optional(),
  levelId: idSchema.optional(),
  crewType: z.enum(["staff", "freelancer", "mission_visa", "other"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(10).max(200).default(50),
});

export const boardSetSchema = z
  .object({
    employeeIds: z.array(idSchema).min(1, "Pick at least one person.").max(100, "Update at most 100 people at once."),
    startDate: dateOnly,
    endDate: dateOnly,
    legendId: idSchema.nullable(),
    note: nullableText(200),
  })
  .refine((value) => value.startDate <= value.endDate, { message: "The end date must be on or after the start date.", path: ["endDate"] });

const tripFields = {
  country: z.string().trim().min(2, "Choose the country.").max(80),
  departOn: optionalDate,
  entryDate: dateOnly,
  exitDate: dateOnly,
  employeeVisaId: idSchema.nullish(),
  notes: nullableText(1000),
  overrideConflicts: z.boolean().optional(),
  overrideReason: nullableText(1000),
};

export const tripCreateSchema = z
  .object({ employeeId: idSchema, ...tripFields })
  .refine((value) => value.entryDate <= value.exitDate, { message: "Leaving must be on or after arriving.", path: ["exitDate"] });

export const tripUpdateSchema = z.object({
  country: tripFields.country.optional(),
  departOn: optionalDate,
  entryDate: dateOnly.optional(),
  exitDate: dateOnly.optional(),
  employeeVisaId: idSchema.nullish(),
  notes: nullableText(1000),
  overrideConflicts: z.boolean().optional(),
  overrideReason: nullableText(1000),
});

export const tripPreviewSchema = z.object({
  employeeId: idSchema,
  country: tripFields.country,
  entryDate: dateOnly,
  exitDate: dateOnly,
  employeeVisaId: idSchema.nullish(),
  excludeTripId: idSchema.nullish(),
});

export const tripFilterSchema = z.object({
  from: dateOnly.optional(),
  to: dateOnly.optional(),
  employeeId: idSchema.optional(),
  country: z.string().trim().max(80).optional(),
});

const visaBaseSchema = z.object({
  visaTypeId: idSchema,
  issuedOn: optionalDate,
  expiresOn: optionalDate,
  reEntryExpiresOn: optionalDate,
  link: documentLink,
  notes: nullableText(1000),
});
export const visaCreateSchema = visaBaseSchema.refine(issuedBeforeExpiry, {
  message: "Expiry must be on or after the issue date.",
  path: ["expiresOn"],
});
export const visaUpdateSchema = visaBaseSchema.partial().refine(issuedBeforeExpiry, {
  message: "Expiry must be on or after the issue date.",
  path: ["expiresOn"],
});

export const skillSchema = z.object({
  name: z.string().trim().min(2).max(120),
  category: z.string().trim().max(60).default("general"),
});

export const settingsSchema = z.object({
  key: z.string().trim().min(1).max(100),
  value: z.unknown(),
});

export const savedViewSchema = z.object({
  name: z.string().trim().min(1).max(120),
  config: z.record(z.string(), z.unknown()),
  isDefault: z.boolean().default(false),
  isShared: z.boolean().default(false),
});

export const notificationReadSchema = z.object({
  ids: z.array(idSchema).max(200).optional(),
  all: z.boolean().optional(),
});

export const projectFilterSchema = z.object({
  status: z.string().optional(),
  priority: z.string().optional(),
  type: z.string().optional(),
  clientId: idSchema.optional(),
  archived: z.enum(["true", "false", "all"]).default("false"),
  from: dateOnly.optional(),
  to: dateOnly.optional(),
  sort: z.enum(["startDate", "name", "status", "createdAt"]).default("startDate"),
  dir: z.enum(["asc", "desc"]).default("asc"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(120).optional(),
});

export const employeeFilterSchema = z.object({
  q: z.string().trim().max(120).optional(),
  departmentId: idSchema.optional(),
  designationId: idSchema.optional(),
  branchId: idSchema.optional(),
  levelId: idSchema.optional(),
  crewType: z.enum(CREW_TYPES as [string, ...string[]]).optional(),
  status: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(100),
});

export const assignmentFilterSchema = z.object({
  q: z.string().trim().max(120).optional(),
  projectId: idSchema.optional(),
  employeeId: idSchema.optional(),
  designationId: idSchema.optional(),
  departmentId: idSchema.optional(),
  status: z.string().optional(),
  from: dateOnly.optional(),
  to: dateOnly.optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  sort: z.enum(["startDate", "employee", "project", "createdAt"]).default("startDate"),
  dir: z.enum(["asc", "desc"]).default("asc"),
});
