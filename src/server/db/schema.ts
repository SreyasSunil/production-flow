import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { relations, sql } from "drizzle-orm";

/* ------------------------------------------------------------------ */
/* Enums                                                               */
/* ------------------------------------------------------------------ */

export const projectStatusEnum = pgEnum("project_status", [
  "tentative",
  "confirmed",
  "planning",
  "in_preparation",
  "in_production",
  "live",
  "completed",
  "cancelled",
  "on_hold",
]);

export const priorityEnum = pgEnum("priority", ["low", "medium", "high", "critical"]);

export const projectTypeEnum = pgEnum("project_type", [
  "corporate",
  "concert",
  "festival",
  "conference",
  "exhibition",
  "broadcast",
  "theatre",
  "sports",
  "worship",
  "activation",
  "other",
]);

export const milestonePhaseEnum = pgEnum("milestone_phase", [
  "load_in",
  "setup",
  "rehearsal",
  "show",
  "strike",
  "load_out",
  "custom",
]);

export const milestoneStatusEnum = pgEnum("milestone_status", [
  "pending",
  "in_progress",
  "completed",
  "at_risk",
  "cancelled",
]);

export const assignmentStatusEnum = pgEnum("assignment_status", [
  "tentative",
  "planned",
  "confirmed",
  "active",
  "completed",
  "cancelled",
]);

export const employeeStatusEnum = pgEnum("employee_status", ["active", "on_leave", "inactive"]);

export const employmentTypeEnum = pgEnum("employment_type", [
  "full_time",
  "part_time",
  "contract",
  "freelance",
]);

export const changeTypeEnum = pgEnum("change_type", [
  "created",
  "updated",
  "dates_changed",
  "extended",
  "shortened",
  "role_changed",
  "reassigned",
  "cancelled",
  "restored",
  "status_changed",
  "notes_updated",
]);

export const availabilityTypeEnum = pgEnum("availability_type", [
  "leave",
  "training",
  "unavailable",
  "travel",
  "partial",
]);

export const availabilityStatusEnum = pgEnum("availability_status", [
  "pending",
  "approved",
  "declined",
]);

export const notificationTypeEnum = pgEnum("notification_type", [
  "conflict",
  "assignment",
  "project",
  "reminder",
  "system",
]);

/** How a person is engaged. Separate from employment_type, which describes their hours. */
export const crewTypeEnum = pgEnum("crew_type", ["staff", "freelancer", "mission_visa", "other"]);

export const visaEntriesEnum = pgEnum("visa_entries", ["single", "multiple"]);

/** What a status-board code means, so the board can total each day (on a job, in the warehouse, off…). */
export const legendCategoryEnum = pgEnum("legend_category", [
  "work",
  "warehouse",
  "off",
  "leave",
  "sick",
  "travel",
  "other",
]);

export const designationCategoryEnum = pgEnum("designation_category", [
  "management",
  "production",
  "technical",
  "operations",
  "creative",
]);

/* ------------------------------------------------------------------ */
/* Identity & RBAC                                                     */
/* ------------------------------------------------------------------ */

export const roles = pgTable(
  "roles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    key: varchar("key", { length: 64 }).notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    description: text("description"),
    isSystem: boolean("is_system").notNull().default(false),
    rank: integer("rank").notNull().default(100),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("roles_key_uq").on(t.key)],
);

export const permissions = pgTable(
  "permissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    key: varchar("key", { length: 80 }).notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    group: varchar("group", { length: 60 }).notNull(),
    description: text("description"),
  },
  (t) => [uniqueIndex("permissions_key_uq").on(t.key)],
);

export const rolePermissions = pgTable(
  "role_permissions",
  {
    roleId: uuid("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "cascade" }),
    permissionId: uuid("permission_id")
      .notNull()
      .references(() => permissions.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.roleId, t.permissionId] })],
);

export const departments = pgTable(
  "departments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: varchar("name", { length: 120 }).notNull(),
    code: varchar("code", { length: 16 }).notNull(),
    color: varchar("color", { length: 24 }).notNull().default("#6366f1"),
    description: text("description"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("departments_name_uq").on(t.name), uniqueIndex("departments_code_uq").on(t.code)],
);

/** Office or country the crew works out of (UAE, KSA, Qatar…). */
export const branches = pgTable(
  "branches",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: varchar("name", { length: 120 }).notNull(),
    code: varchar("code", { length: 16 }).notNull(),
    country: varchar("country", { length: 80 }),
    timezone: varchar("timezone", { length: 64 }).notNull().default("Asia/Dubai"),
    color: varchar("color", { length: 24 }).notNull().default("#0ea5e9"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("branches_name_uq").on(t.name), uniqueIndex("branches_code_uq").on(t.code)],
);

/**
 * Seniority levels defined by the admin (Director, Head, Supervisor…). Lower rank = more senior.
 * Designations sit on a level so crew can be sorted and counted by seniority across departments.
 */
export const crewLevels = pgTable(
  "crew_levels",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: varchar("name", { length: 80 }).notNull(),
    rank: integer("rank").notNull().default(100),
    color: varchar("color", { length: 24 }).notNull().default("#64748b"),
    description: text("description"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("crew_levels_name_uq").on(t.name), index("crew_levels_rank_idx").on(t.rank)],
);

export const designations = pgTable(
  "designations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: varchar("name", { length: 120 }).notNull(),
    /** Null = a title shared by every department. */
    departmentId: uuid("department_id").references(() => departments.id, { onDelete: "set null" }),
    levelId: uuid("level_id").references(() => crewLevels.id, { onDelete: "set null" }),
    category: designationCategoryEnum("category").notNull().default("technical"),
    color: varchar("color", { length: 24 }).notNull().default("#64748b"),
    description: text("description"),
    isManagerial: boolean("is_managerial").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  // Departments may reuse a title ("Technician" in Audio and in Video), so names are unique per department.
  (t) => [
    uniqueIndex("designations_department_name_uq").on(t.departmentId, t.name),
    index("designations_level_idx").on(t.levelId),
  ],
);

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: varchar("email", { length: 254 }).notNull(),
    name: varchar("name", { length: 160 }).notNull(),
    passwordHash: text("password_hash").notNull(),
    roleId: uuid("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "restrict" }),
    employeeId: uuid("employee_id").references(() => employees.id, { onDelete: "set null" }),
    isActive: boolean("is_active").notNull().default(true),
    // Set when an admin issues a temporary password; the user must pick their own before continuing.
    mustChangePassword: boolean("must_change_password").notNull().default(false),
    passwordChangedAt: timestamp("password_changed_at", { withTimezone: true }),
    // Which crew this login may see and edit. "All" is the default so existing logins keep their access;
    // otherwise the lists live in user_departments / user_branches. Super Admin always sees everyone.
    allDepartments: boolean("all_departments").notNull().default(true),
    allBranches: boolean("all_branches").notNull().default(true),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("users_email_uq").on(t.email), uniqueIndex("users_employee_uq").on(t.employeeId)],
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tokenHash: text("token_hash").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    ipAddress: varchar("ip_address", { length: 64 }),
    userAgent: text("user_agent"),
  },
  (t) => [uniqueIndex("sessions_token_uq").on(t.tokenHash), index("sessions_user_idx").on(t.userId)],
);

/* ------------------------------------------------------------------ */
/* People                                                              */
/* ------------------------------------------------------------------ */

export const skills = pgTable(
  "skills",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: varchar("name", { length: 120 }).notNull(),
    category: varchar("category", { length: 60 }).notNull().default("general"),
  },
  (t) => [uniqueIndex("skills_name_uq").on(t.name)],
);

export const employees = pgTable(
  "employees",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    employeeCode: varchar("employee_code", { length: 24 }).notNull(),
    firstName: varchar("first_name", { length: 80 }).notNull(),
    lastName: varchar("last_name", { length: 80 }).notNull(),
    email: varchar("email", { length: 254 }).notNull(),
    phone: varchar("phone", { length: 40 }),
    designationId: uuid("designation_id")
      .notNull()
      .references(() => designations.id, { onDelete: "restrict" }),
    departmentId: uuid("department_id")
      .notNull()
      .references(() => departments.id, { onDelete: "restrict" }),
    branchId: uuid("branch_id").references(() => branches.id, { onDelete: "restrict" }),
    crewType: crewTypeEnum("crew_type").notNull().default("staff"),
    status: employeeStatusEnum("status").notNull().default("active"),
    employmentType: employmentTypeEnum("employment_type").notNull().default("full_time"),
    weeklyCapacityHours: integer("weekly_capacity_hours").notNull().default(40),
    location: varchar("location", { length: 120 }),
    timezone: varchar("timezone", { length: 64 }).notNull().default("UTC"),
    hireDate: date("hire_date"),
    nationality: varchar("nationality", { length: 80 }),
    dateOfBirth: date("date_of_birth"),
    emergencyContactName: varchar("emergency_contact_name", { length: 120 }),
    emergencyContactPhone: varchar("emergency_contact_phone", { length: 40 }),
    avatarColor: varchar("avatar_color", { length: 24 }).notNull().default("#6366f1"),
    // A small square photo (resized in the browser, about 20 KB) as a data URL. It is served from its own
    // address so lists and the status board only carry photo_updated_at, never the image itself.
    photo: text("photo"),
    photoUpdatedAt: timestamp("photo_updated_at", { withTimezone: true }),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("employees_code_uq").on(t.employeeCode),
    uniqueIndex("employees_email_uq").on(t.email),
    index("employees_designation_idx").on(t.designationId),
    index("employees_department_idx").on(t.departmentId),
    index("employees_branch_idx").on(t.branchId),
    index("employees_status_idx").on(t.status),
  ],
);

export const employeeSkills = pgTable(
  "employee_skills",
  {
    employeeId: uuid("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "cascade" }),
    skillId: uuid("skill_id")
      .notNull()
      .references(() => skills.id, { onDelete: "cascade" }),
    level: integer("level").notNull().default(3),
    yearsExperience: numeric("years_experience", { precision: 4, scale: 1 }),
  },
  (t) => [primaryKey({ columns: [t.employeeId, t.skillId] })],
);

export const documentTypeEnum = pgEnum("document_type", [
  "emirates_id",
  "visa",
  "passport",
  "labour_card",
  "driving_licence",
  "licence",
  "certification",
  "other",
]);

/** Identity documents, visas, licences and certifications, each with an optional expiry. */
export const employeeDocuments = pgTable(
  "employee_documents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    employeeId: uuid("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "cascade" }),
    type: documentTypeEnum("type").notNull(),
    /** Free label, e.g. "Rigging certificate" or "Employment visa". */
    title: varchar("title", { length: 160 }),
    // No document numbers or files are stored: only dates and a link to the scan in OneDrive,
    // where access is controlled by the company's own Microsoft permissions.
    link: varchar("link", { length: 1000 }),
    issuedOn: date("issued_on"),
    expiresOn: date("expires_on"),
    notes: text("notes"),
    createdById: uuid("created_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("employee_documents_employee_idx").on(t.employeeId),
    index("employee_documents_expiry_idx").on(t.expiresOn),
  ],
);

/** Visa rules defined by the admin, e.g. "KSA work visit — 90 days, multiple entry". */
export const visaTypes = pgTable(
  "visa_types",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: varchar("name", { length: 120 }).notNull(),
    country: varchar("country", { length: 80 }),
    /** Used to suggest the expiry date from the issue date. */
    validityDays: integer("validity_days"),
    /** Longest single stay allowed in the country, if the visa limits it. */
    maxStayDays: integer("max_stay_days"),
    /**
     * Total days the holder may spend in the country on one visa, across every trip. Null means
     * days aren't counted (residence visas). Drives the KSA-1, KSA-2… counter and the hard stop.
     */
    allowedDays: integer("allowed_days"),
    /** Warn when this many allowed days or fewer are left. */
    stayWarnDays: integer("stay_warn_days").notNull().default(10),
    entries: visaEntriesEnum("entries").notNull().default("multiple"),
    /** Warn this many days before expiry. */
    alertDays: integer("alert_days").notNull().default(30),
    notes: text("notes"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("visa_types_name_uq").on(t.name)],
);

/** A visa held by a crew member. A person can hold several at once (residence, KSA, Qatar…). */
export const employeeVisas = pgTable(
  "employee_visas",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    employeeId: uuid("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "cascade" }),
    visaTypeId: uuid("visa_type_id")
      .notNull()
      .references(() => visaTypes.id, { onDelete: "restrict" }),
    issuedOn: date("issued_on"),
    expiresOn: date("expires_on"),
    /** Some visas lapse if the holder stays outside the country past this date. */
    reEntryExpiresOn: date("re_entry_expires_on"),
    link: varchar("link", { length: 1000 }),
    notes: text("notes"),
    createdById: uuid("created_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("employee_visas_employee_idx").on(t.employeeId),
    index("employee_visas_type_idx").on(t.visaTypeId),
    index("employee_visas_expiry_idx").on(t.expiresOn),
    check("employee_visas_dates_ck", sql`${t.issuedOn} is null or ${t.expiresOn} is null or ${t.issuedOn} <= ${t.expiresOn}`),
  ],
);

/**
 * Codes shown on the crew status board (WH, OFF, SICK…). Job codes come from projects instead.
 * A system key marks the codes CrewFlow fills in itself (leave, travel days), so they can be
 * renamed or recoloured but never deleted.
 */
export const crewLegends = pgTable(
  "crew_legends",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: varchar("code", { length: 16 }).notNull(),
    name: varchar("name", { length: 80 }).notNull(),
    color: varchar("color", { length: 24 }).notNull().default("#64748b"),
    category: legendCategoryEnum("category").notNull().default("other"),
    systemKey: varchar("system_key", { length: 32 }),
    sortOrder: integer("sort_order").notNull().default(100),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("crew_legends_code_uq").on(t.code), uniqueIndex("crew_legends_system_key_uq").on(t.systemKey)],
);

/** A code typed onto the board for one person on one day. Overrides anything CrewFlow fills in. */
export const crewDayStatus = pgTable(
  "crew_day_status",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    employeeId: uuid("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    legendId: uuid("legend_id")
      .notNull()
      .references(() => crewLegends.id, { onDelete: "restrict" }),
    note: varchar("note", { length: 200 }),
    updatedById: uuid("updated_by_id").references(() => users.id, { onDelete: "set null" }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("crew_day_status_employee_day_uq").on(t.employeeId, t.day), index("crew_day_status_day_idx").on(t.day)],
);

/**
 * A stay in another country. Every day from entry to exit (both included) counts against the visa
 * it is made on. Trips created from a booking follow that booking until someone edits them.
 */
export const crewTrips = pgTable(
  "crew_trips",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    employeeId: uuid("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "cascade" }),
    country: varchar("country", { length: 80 }).notNull(),
    /** Optional day(s) on the road before arriving; shown as TRAVEL and not counted. */
    departOn: date("depart_on"),
    entryDate: date("entry_date").notNull(),
    exitDate: date("exit_date").notNull(),
    employeeVisaId: uuid("employee_visa_id").references(() => employeeVisas.id, { onDelete: "set null" }),
    assignmentId: uuid("assignment_id").references(() => projectAssignments.id, { onDelete: "set null" }),
    /** True while the trip still follows its booking; a manual edit sets it to false. */
    autoManaged: boolean("auto_managed").notNull().default(false),
    overrideReason: text("override_reason"),
    notes: text("notes"),
    createdById: uuid("created_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("crew_trips_employee_dates_idx").on(t.employeeId, t.entryDate, t.exitDate),
    index("crew_trips_visa_idx").on(t.employeeVisaId),
    index("crew_trips_assignment_idx").on(t.assignmentId),
    check("crew_trips_dates_ck", sql`${t.entryDate} <= ${t.exitDate}`),
    check("crew_trips_depart_ck", sql`${t.departOn} is null or ${t.departOn} <= ${t.entryDate}`),
  ],
);

/** Departments a login is limited to, when users.all_departments is false. */
export const userDepartments = pgTable(
  "user_departments",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    departmentId: uuid("department_id")
      .notNull()
      .references(() => departments.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.departmentId] })],
);

/** Branches a login is limited to, when users.all_branches is false. */
export const userBranches = pgTable(
  "user_branches",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.branchId] })],
);

/** Company property issued to a crew member (laptop, phone, radio, vehicle…). */
export const employeeAssets = pgTable(
  "employee_assets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    employeeId: uuid("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 160 }).notNull(),
    assetTag: varchar("asset_tag", { length: 80 }),
    issuedOn: date("issued_on"),
    returnedOn: date("returned_on"),
    condition: varchar("condition", { length: 120 }),
    notes: text("notes"),
    createdById: uuid("created_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("employee_assets_employee_idx").on(t.employeeId)],
);

export const employeeAvailability = pgTable(
  "employee_availability",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    employeeId: uuid("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "cascade" }),
    startDate: date("start_date").notNull(),
    endDate: date("end_date").notNull(),
    type: availabilityTypeEnum("type").notNull().default("leave"),
    status: availabilityStatusEnum("status").notNull().default("approved"),
    reason: text("reason"),
    createdById: uuid("created_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("availability_employee_dates_idx").on(t.employeeId, t.startDate, t.endDate),
    check("availability_dates_ck", sql`${t.startDate} <= ${t.endDate}`),
  ],
);

/* ------------------------------------------------------------------ */
/* Clients, venues & projects                                          */
/* ------------------------------------------------------------------ */

export const clients = pgTable(
  "clients",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: varchar("name", { length: 160 }).notNull(),
    contactName: varchar("contact_name", { length: 120 }),
    email: varchar("email", { length: 254 }),
    phone: varchar("phone", { length: 40 }),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("clients_name_uq").on(t.name)],
);

export const venues = pgTable(
  "venues",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: varchar("name", { length: 160 }).notNull(),
    city: varchar("city", { length: 100 }),
    country: varchar("country", { length: 100 }),
    address: text("address"),
    capacity: integer("capacity"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("venues_name_city_uq").on(t.name, t.city)],
);

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectCode: varchar("project_code", { length: 32 }).notNull(),
    name: varchar("name", { length: 200 }).notNull(),
    clientId: uuid("client_id").references(() => clients.id, { onDelete: "set null" }),
    venueId: uuid("venue_id").references(() => venues.id, { onDelete: "set null" }),
    projectType: projectTypeEnum("project_type").notNull().default("corporate"),
    status: projectStatusEnum("status").notNull().default("tentative"),
    priority: priorityEnum("priority").notNull().default("medium"),
    description: text("description"),
    notes: text("notes"),
    startDate: date("start_date").notNull(),
    endDate: date("end_date").notNull(),
    loadInDate: date("load_in_date"),
    setupDate: date("setup_date"),
    rehearsalDate: date("rehearsal_date"),
    showDate: date("show_date"),
    strikeDate: date("strike_date"),
    loadOutDate: date("load_out_date"),
    timezone: varchar("timezone", { length: 64 }).notNull().default("UTC"),
    color: varchar("color", { length: 24 }),
    /** Short code shown on the status board, e.g. GITEX. Falls back to the project code. */
    boardCode: varchar("board_code", { length: 16 }),
    /** Where the job happens. Crew from a branch in another country get a trip automatically. */
    country: varchar("country", { length: 80 }),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdById: uuid("created_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("projects_code_uq").on(t.projectCode),
    index("projects_status_idx").on(t.status),
    index("projects_dates_idx").on(t.startDate, t.endDate),
    index("projects_archived_idx").on(t.archivedAt),
    index("projects_client_idx").on(t.clientId),
    check("projects_dates_ck", sql`${t.startDate} <= ${t.endDate}`),
  ],
);

export const projectMilestones = pgTable(
  "project_milestones",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 200 }).notNull(),
    description: text("description"),
    phase: milestonePhaseEnum("phase").notNull().default("custom"),
    status: milestoneStatusEnum("status").notNull().default("pending"),
    startAt: timestamp("start_at", { withTimezone: true }).notNull(),
    endAt: timestamp("end_at", { withTimezone: true }),
    allDay: boolean("all_day").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("milestones_project_idx").on(t.projectId, t.startAt)],
);

export const projectStaffingRequirements = pgTable(
  "project_staffing_requirements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    designationId: uuid("designation_id")
      .notNull()
      .references(() => designations.id, { onDelete: "restrict" }),
    requiredCount: integer("required_count").notNull().default(1),
    notes: text("notes"),
  },
  (t) => [
    uniqueIndex("staffing_req_uq").on(t.projectId, t.designationId),
    check("staffing_required_positive_ck", sql`${t.requiredCount} >= 0`),
  ],
);

/* ------------------------------------------------------------------ */
/* Assignments & immutable history                                     */
/* ------------------------------------------------------------------ */

export const projectAssignments = pgTable(
  "project_assignments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "restrict" }),
    employeeId: uuid("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "restrict" }),
    designationId: uuid("designation_id")
      .notNull()
      .references(() => designations.id, { onDelete: "restrict" }),
    startDate: date("start_date").notNull(),
    endDate: date("end_date").notNull(),
    status: assignmentStatusEnum("status").notNull().default("planned"),
    isLead: boolean("is_lead").notNull().default(false),
    notes: text("notes"),
    assignedById: uuid("assigned_by_id").references(() => users.id, { onDelete: "set null" }),
    overrideConflicts: boolean("override_conflicts").notNull().default(false),
    overrideReason: text("override_reason"),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("assignments_employee_dates_idx").on(t.employeeId, t.startDate, t.endDate),
    index("assignments_project_dates_idx").on(t.projectId, t.startDate, t.endDate),
    index("assignments_status_idx").on(t.status),
    index("assignments_designation_idx").on(t.designationId),
    check("assignments_dates_ck", sql`${t.startDate} <= ${t.endDate}`),
  ],
);

/**
 * Immutable, append-only record of every assignment mutation.
 * UPDATE / DELETE is blocked by a database trigger (see drizzle/0001_immutability.sql).
 */
export const assignmentChangeEvents = pgTable(
  "assignment_change_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    assignmentId: uuid("assignment_id")
      .notNull()
      .references(() => projectAssignments.id, { onDelete: "restrict" }),
    employeeId: uuid("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "restrict" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "restrict" }),
    changeType: changeTypeEnum("change_type").notNull(),
    previousEmployeeId: uuid("previous_employee_id").references(() => employees.id, {
      onDelete: "restrict",
    }),
    newEmployeeId: uuid("new_employee_id").references(() => employees.id, { onDelete: "restrict" }),
    previousRoleId: uuid("previous_role_id").references(() => designations.id, {
      onDelete: "restrict",
    }),
    newRoleId: uuid("new_role_id").references(() => designations.id, { onDelete: "restrict" }),
    previousStartDate: date("previous_start_date"),
    newStartDate: date("new_start_date"),
    previousEndDate: date("previous_end_date"),
    newEndDate: date("new_end_date"),
    previousStatus: assignmentStatusEnum("previous_status"),
    newStatus: assignmentStatusEnum("new_status"),
    previousNotes: text("previous_notes"),
    newNotes: text("new_notes"),
    reason: text("reason"),
    overrideConflicts: boolean("override_conflicts").notNull().default(false),
    conflictSummary: jsonb("conflict_summary"),
    metadata: jsonb("metadata"),
    changedById: uuid("changed_by_id").references(() => users.id, { onDelete: "set null" }),
    changedAt: timestamp("changed_at", { withTimezone: true }).notNull().defaultNow(),
    requestId: varchar("request_id", { length: 64 }),
  },
  (t) => [
    index("change_events_assignment_idx").on(t.assignmentId, t.changedAt),
    index("change_events_employee_idx").on(t.employeeId, t.changedAt),
    index("change_events_project_idx").on(t.projectId, t.changedAt),
    index("change_events_changed_at_idx").on(t.changedAt),
    index("change_events_changed_by_idx").on(t.changedById),
    index("change_events_type_idx").on(t.changeType),
  ],
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    action: varchar("action", { length: 80 }).notNull(),
    entityType: varchar("entity_type", { length: 60 }).notNull(),
    entityId: uuid("entity_id"),
    summary: text("summary"),
    before: jsonb("before"),
    after: jsonb("after"),
    ipAddress: varchar("ip_address", { length: 64 }),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("audit_entity_idx").on(t.entityType, t.entityId),
    index("audit_created_idx").on(t.createdAt),
    index("audit_actor_idx").on(t.actorId),
  ],
);

/* ------------------------------------------------------------------ */
/* Notifications, settings, saved views                                */
/* ------------------------------------------------------------------ */

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: notificationTypeEnum("type").notNull().default("system"),
    title: varchar("title", { length: 200 }).notNull(),
    body: text("body"),
    link: text("link"),
    entityType: varchar("entity_type", { length: 60 }),
    entityId: uuid("entity_id"),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("notifications_user_idx").on(t.userId, t.readAt, t.createdAt)],
);

export const settings = pgTable("settings", {
  key: varchar("key", { length: 100 }).primaryKey(),
  value: jsonb("value").notNull(),
  updatedById: uuid("updated_by_id").references(() => users.id, { onDelete: "set null" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const savedCalendarViews = pgTable(
  "saved_calendar_views",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 120 }).notNull(),
    config: jsonb("config").notNull(),
    isDefault: boolean("is_default").notNull().default(false),
    isShared: boolean("is_shared").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("saved_views_user_name_uq").on(t.userId, t.name)],
);

/* ------------------------------------------------------------------ */
/* Relations                                                           */
/* ------------------------------------------------------------------ */

export const employeeRelations = relations(employees, ({ one, many }) => ({
  designation: one(designations, {
    fields: [employees.designationId],
    references: [designations.id],
  }),
  department: one(departments, { fields: [employees.departmentId], references: [departments.id] }),
  skills: many(employeeSkills),
  assignments: many(projectAssignments),
  availability: many(employeeAvailability),
}));

export const projectRelations = relations(projects, ({ one, many }) => ({
  client: one(clients, { fields: [projects.clientId], references: [clients.id] }),
  venue: one(venues, { fields: [projects.venueId], references: [venues.id] }),
  milestones: many(projectMilestones),
  assignments: many(projectAssignments),
  staffing: many(projectStaffingRequirements),
}));

export const assignmentRelations = relations(projectAssignments, ({ one }) => ({
  project: one(projects, { fields: [projectAssignments.projectId], references: [projects.id] }),
  employee: one(employees, { fields: [projectAssignments.employeeId], references: [employees.id] }),
  role: one(designations, {
    fields: [projectAssignments.designationId],
    references: [designations.id],
  }),
}));

export type Employee = typeof employees.$inferSelect;
export type Project = typeof projects.$inferSelect;
export type Assignment = typeof projectAssignments.$inferSelect;
export type AssignmentChangeEvent = typeof assignmentChangeEvents.$inferSelect;
export type UserRow = typeof users.$inferSelect;
export type Role = typeof roles.$inferSelect;
