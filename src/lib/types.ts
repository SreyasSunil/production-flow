import type {
  AssignmentStatus,
  ChangeType,
  EmployeeStatus,
  Priority,
  ProjectStatus,
  ProjectType,
} from "@/lib/constants";

export type Paginated<T> = {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

export type LookupOption = { id: string; name: string; color?: string | null };

export type ClientRef = {
  id: string;
  name: string;
};

export type VenueRef = {
  id: string;
  name: string;
  city: string | null;
};

export type ProjectSummary = {
  id: string;
  projectCode: string;
  name: string;
  status: ProjectStatus;
  priority: Priority;
  projectType: ProjectType;
  startDate: string;
  endDate: string;
  loadInDate: string | null;
  showDate: string | null;
  loadOutDate: string | null;
  color: string | null;
  /** Short code shown on the status board; null = use the project code. */
  boardCode: string | null;
  /** Where the job is; crew based in another country get a trip. */
  country: string | null;
  archivedAt: string | null;
  client: ClientRef | null;
  venue: VenueRef | null;
  assignmentCount: number;
  openPositions: number;
  requiredHeadcount: number;
  milestoneCount: number;
  progress: number;
  createdAt: string;
};

export type ProjectDetail = ProjectSummary & {
  description: string | null;
  notes: string | null;
  timezone: string;
  setupDate: string | null;
  rehearsalDate: string | null;
  strikeDate: string | null;
  updatedAt: string;
  createdById: string | null;
  milestones: Milestone[];
  staffingRequirements: StaffingRequirement[];
  assignments: AssignmentRow[];
  history: HistoryEvent[];
  canManage: boolean;
};

export type Milestone = {
  id: string;
  projectId: string;
  title: string;
  description: string | null;
  phase: string;
  status: string;
  startAt: string;
  endAt: string | null;
  allDay: boolean;
  sortOrder: number;
};

export type StaffingRequirement = {
  id: string;
  designationId: string;
  designationName: string;
  designationColor: string;
  isManagerial: boolean;
  requiredCount: number;
  filledCount: number;
  notes: string | null;
};

export type AssignmentRow = {
  id: string;
  projectId: string;
  projectName: string;
  projectCode: string;
  projectStatus: ProjectStatus;
  projectColor: string | null;
  clientName: string | null;
  venueName: string | null;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  employeeColor: string;
  employeeStatus: EmployeeStatus;
  designationId: string;
  designationName: string;
  designationColor: string;
  departmentId: string;
  departmentName: string;
  startDate: string;
  endDate: string;
  status: AssignmentStatus;
  isLead: boolean;
  notes: string | null;
  overrideConflicts: boolean;
  overrideReason: string | null;
  version: number;
  assignedBy: string | null;
  createdAt: string;
  updatedAt: string;
};

export type HistoryEvent = {
  id: string;
  assignmentId: string;
  employeeId: string;
  employeeName: string;
  employeeColor: string;
  projectId: string;
  projectName: string;
  projectCode: string;
  changeType: ChangeType;
  previousEmployeeId: string | null;
  previousEmployeeName: string | null;
  newEmployeeId: string | null;
  newEmployeeName: string | null;
  previousRoleId: string | null;
  previousRoleName: string | null;
  newRoleId: string | null;
  newRoleName: string | null;
  previousStartDate: string | null;
  newStartDate: string | null;
  previousEndDate: string | null;
  newEndDate: string | null;
  previousStatus: AssignmentStatus | null;
  newStatus: AssignmentStatus | null;
  previousNotes: string | null;
  newNotes: string | null;
  reason: string | null;
  overrideConflicts: boolean;
  conflictSummary: unknown;
  changedById: string | null;
  changedByName: string | null;
  changedAt: string;
};

export type EmployeeSummary = {
  id: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  name: string;
  email: string;
  phone: string | null;
  designationId: string;
  designationName: string;
  designationColor: string;
  designationCategory: string;
  departmentId: string;
  departmentName: string;
  departmentColor: string;
  branchId: string | null;
  branchName: string | null;
  branchCode: string | null;
  crewType: CrewType;
  levelId: string | null;
  levelName: string | null;
  levelRank: number | null;
  status: EmployeeStatus;
  employmentType: string;
  weeklyCapacityHours: number;
  location: string | null;
  timezone: string;
  hireDate: string | null;
  avatarColor: string;
  /** Versioned address of the crew photo, or null when there is none. */
  photoUrl: string | null;
  notes: string | null;
  nationality: string | null;
  dateOfBirth: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  activeAssignments: number;
  upcomingAssignments: number;
  utilization: number;
  skills: string[];
};

export type DocumentStatus = "expired" | "expiring" | "valid" | "no_expiry";

export type EmployeeDocumentRow = {
  id: string;
  employeeId: string;
  type: string;
  title: string | null;
  /** OneDrive link to the scan. Null and linkHidden=true unless the viewer has employees.view_sensitive. */
  link: string | null;
  linkHidden: boolean;
  issuedOn: string | null;
  expiresOn: string | null;
  notes: string | null;
  status: DocumentStatus;
  daysToExpiry: number | null;
};

export type ExpiringDocumentRow = EmployeeDocumentRow & {
  employeeName: string;
  employeeColor: string;
  designationName: string;
};

export type CrewType = "staff" | "freelancer" | "mission_visa" | "other";

export type VisaTypeRow = {
  id: string;
  name: string;
  country: string | null;
  validityDays: number | null;
  maxStayDays: number | null;
  entries: "single" | "multiple";
  alertDays: number;
  /** Total days allowed in the country per visa; null = days aren't counted. */
  allowedDays: number | null;
  stayWarnDays: number;
  notes: string | null;
  isActive: boolean;
  holderCount: number;
};

/** How many of a visa's allowed days are used, counting trips already planned. */
export type VisaDayUsage = {
  employeeVisaId: string;
  allowedDays: number | null;
  usedDays: number;
  usedToDate: number;
  remainingDays: number | null;
  status: "ok" | "low" | "over" | "uncounted";
};

export type TripRow = {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeColor: string;
  departmentName: string;
  branchName: string | null;
  country: string;
  countryShort: string;
  departOn: string | null;
  entryDate: string;
  exitDate: string;
  days: number;
  employeeVisaId: string | null;
  visaTypeName: string | null;
  usage: VisaDayUsage | null;
  assignmentId: string | null;
  projectId: string | null;
  projectName: string | null;
  autoManaged: boolean;
  overrideReason: string | null;
  notes: string | null;
};

export type TravelAlerts = {
  movements: Array<TripRow & { kind: "entry" | "exit"; date: string }>;
  lowVisas: Array<{
    employeeVisaId: string;
    employeeId: string;
    employeeName: string;
    employeeColor: string;
    visaTypeName: string;
    countryShort: string;
    usage: VisaDayUsage;
  }>;
};

export type LegendCategory = "work" | "warehouse" | "off" | "leave" | "sick" | "travel" | "other";

export type LegendRow = {
  id: string;
  code: string;
  name: string;
  color: string;
  category: LegendCategory;
  systemKey: string | null;
  sortOrder: number;
  isActive: boolean;
  useCount: number;
};

/** One cell of the status board. */
export type BoardCell = {
  code: string;
  color: string;
  category: LegendCategory;
  /** Where the code came from: typed by hand, a trip, a booking or leave. */
  source: "manual" | "trip" | "job" | "leave";
  title: string;
  note?: string | null;
  /** Day on the visa, e.g. "KSA-5"; with its state for colouring. */
  counter?: string | null;
  counterState?: "ok" | "low" | "over" | "no_visa";
  /** What CrewFlow would show if the manual code were cleared. */
  autoCode?: string | null;
};

export type BoardPayload = {
  from: string;
  to: string;
  days: string[];
  people: Array<{
    id: string;
    name: string;
    color: string;
    /** Versioned address of the crew photo, or null when there is none. */
    photoUrl: string | null;
    designationName: string;
    designationColor: string;
    departmentName: string;
    branchName: string | null;
    levelName: string | null;
    crewType: CrewType;
  }>;
  cells: Record<string, Record<string, BoardCell>>;
  /** Per day: how many people are in each category, plus "available" (nothing on the board). */
  totals: Record<string, Record<LegendCategory | "available", number>>;
  total: number;
  page: number;
  totalPages: number;
};

export type EmployeeVisaRow = {
  id: string;
  employeeId: string;
  visaTypeId: string;
  visaTypeName: string;
  country: string | null;
  entries: "single" | "multiple";
  maxStayDays: number | null;
  alertDays: number;
  issuedOn: string | null;
  expiresOn: string | null;
  reEntryExpiresOn: string | null;
  link: string | null;
  linkHidden: boolean;
  notes: string | null;
  /** Based on whichever comes first: the expiry or the re-entry deadline. */
  status: DocumentStatus;
  daysToExpiry: number | null;
  dueDate: string | null;
  dueKind: "expiry" | "re_entry" | null;
  allowedDays: number | null;
  /** Days used on this visa, counting planned trips. Null when days aren't counted. */
  usage: VisaDayUsage | null;
};

export type ExpiringVisaRow = EmployeeVisaRow & {
  employeeName: string;
  employeeColor: string;
  designationName: string;
  departmentName: string;
  branchName: string | null;
};

export type BranchRow = {
  id: string;
  name: string;
  code: string;
  country: string | null;
  timezone: string;
  color: string;
  isActive: boolean;
  employeeCount: number;
};

export type CrewLevelRow = {
  id: string;
  name: string;
  rank: number;
  color: string;
  description: string | null;
  designationCount: number;
};

export type EmployeeAssetRow = {
  id: string;
  employeeId: string;
  name: string;
  assetTag: string | null;
  issuedOn: string | null;
  returnedOn: string | null;
  condition: string | null;
  notes: string | null;
};

export type EmployeeDetail = EmployeeSummary & {
  documents: EmployeeDocumentRow[];
  assets: EmployeeAssetRow[];
  visas: EmployeeVisaRow[];
  assignments: AssignmentRow[];
  history: HistoryEvent[];
  availability: AvailabilityRow[];
  pastProjects: Array<{ projectId: string; projectName: string; projectCode: string; startDate: string; endDate: string }>;
};

export type AvailabilityRow = {
  id: string;
  employeeId: string;
  employeeName: string;
  startDate: string;
  endDate: string;
  type: string;
  status: string;
  reason: string | null;
  createdByName: string | null;
  createdAt: string;
};

export type Conflict = {
  type: "overlap" | "availability" | "inactive_employee" | "outside_project" | "role_mismatch" | "visa";
  severity: "error" | "warning" | "info";
  message: string;
  assignmentId?: string;
  projectId?: string;
  projectName?: string;
  startDate?: string;
  endDate?: string;
  status?: string;
  availabilityId?: string;
};

export type CalendarProject = {
  id: string;
  projectCode: string;
  name: string;
  status: ProjectStatus;
  priority: Priority;
  startDate: string;
  endDate: string;
  color: string | null;
  clientName: string | null;
  venueName: string | null;
  assignmentCount: number;
  roles: string[];
};

export type CalendarAssignment = {
  id: string;
  projectId: string;
  projectName: string;
  projectCode: string;
  projectStatus: ProjectStatus;
  projectColor: string | null;
  employeeId: string;
  employeeName: string;
  employeeColor: string;
  designationId: string;
  designationName: string;
  designationColor: string;
  startDate: string;
  endDate: string;
  status: AssignmentStatus;
  isLead: boolean;
};

export type CalendarPerson = {
  id: string;
  name: string;
  color: string;
  designationId: string;
  designationName: string;
};

export type CalendarPayload = {
  from: string;
  to: string;
  projects: CalendarProject[];
  people: CalendarPerson[];
  assignments: CalendarAssignment[];
  availability: AvailabilityRow[];
  conflicts: Record<string, Conflict[]>;
  employeeConflicts: Record<string, Conflict[]>;
  stats: {
    activeProjects: number;
    assignments: number;
    peopleBooked: number;
    conflicts: number;
    gaps: number;
  };
  savedViews: SavedView[];
};

export type SavedView = {
  id: string;
  name: string;
  config: Record<string, unknown>;
  isDefault: boolean;
  isShared: boolean;
  userId: string;
};

export type NotificationItem = {
  id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  readAt: string | null;
  createdAt: string;
};

export type OverviewStats = {
  kpis: {
    totalProjects: number;
    activeProjects: number;
    upcomingProjects: number;
    completedProjects: number;
    onHoldProjects: number;
    totalPeople: number;
    availablePeople: number;
    bookedToday: number;
    conflicts: number;
    openPositions: number;
  };
  statusBreakdown: Array<{ status: ProjectStatus; count: number }>;
  roleAllocation: Array<{ designationName: string; color: string; count: number }>;
  workload: Array<{
    employeeId: string;
    name: string;
    color: string;
    designationName: string;
    assignedDays: number;
    utilization: number;
  }>;
  monthlyVolume: Array<{ month: string; projects: number; assignments: number }>;
  upcoming: ProjectSummary[];
  liveProjects: ProjectSummary[];
  conflicts: Array<{
    assignmentId: string;
    employeeName: string;
    projectName: string;
    message: string;
    startDate: string;
    endDate: string;
  }>;
  gaps: Array<{
    projectId: string;
    projectName: string;
    projectCode: string;
    designationName: string;
    required: number;
    filled: number;
  }>;
  recentChanges: HistoryEvent[];
  changeVolume: Array<{ date: string; count: number }>;
};

export type AnalyticsPayload = {
  range: { from: string; to: string };
  kpis: {
    projects: number;
    assignments: number;
    people: number;
    utilisation: number;
    conflicts: number;
    changes: number;
    openPositions: number;
    avgStaffPerProject: number;
  };
  statusBreakdown: Array<{ status: ProjectStatus; count: number }>;
  monthlyVolume: Array<{ month: string; projects: number; assignments: number; completed: number }>;
  designationAllocation: Array<{ name: string; color: string; count: number; people: number }>;
  departmentAllocation: Array<{ name: string; color: string; count: number }>;
  utilisation: Array<{
    employeeId: string;
    name: string;
    color: string;
    designationName: string;
    assignedDays: number;
    capacityDays: number;
    utilisation: number;
  }>;
  changeVolume: Array<{ date: string; count: number }>;
  changeBreakdown: Array<{ changeType: ChangeType; count: number }>;
  topProjects: Array<{ projectId: string; name: string; code: string; assignmentDays: number; headcount: number }>;
};

export type SearchResults = {
  projects: Array<{ id: string; name: string; projectCode: string; status: string }>;
  employees: Array<{ id: string; name: string; designationName: string; status: string }>;
  clients: Array<{ id: string; name: string }>;
  pages: Array<{ href: string; label: string }>;
};

export type AdminData = {
  users: Array<{
    id: string;
    name: string;
    email: string;
    roleId: string;
    roleName: string;
    roleKey: string;
    employeeId: string | null;
    employeeName: string | null;
    isActive: boolean;
    mustChangePassword: boolean;
    lastLoginAt: string | null;
    createdAt: string;
    /** Null = all departments / all branches. */
    departmentIds: string[] | null;
    branchIds: string[] | null;
  }>;
  roles: Array<{
    id: string;
    key: string;
    name: string;
    description: string | null;
    isSystem: boolean;
    permissionKeys: string[];
    userCount: number;
  }>;
  departments: Array<{
    id: string;
    name: string;
    code: string;
    color: string;
    description: string | null;
    employeeCount: number;
  }>;
  designations: Array<{
    id: string;
    name: string;
    category: string;
    color: string;
    isManagerial: boolean;
    description: string | null;
    employeeCount: number;
    departmentId: string | null;
    departmentName: string | null;
    levelId: string | null;
    levelName: string | null;
  }>;
  branches: BranchRow[];
  levels: CrewLevelRow[];
  legends: LegendRow[];
  visaTypes: VisaTypeRow[];
  skills: Array<{ id: string; name: string; category: string; employeeCount: number }>;
  settings: Record<string, unknown>;
};

export type LookupsPayload = {
  projects: Array<{
    id: string;
    name: string;
    projectCode: string;
    status: ProjectStatus;
    color: string | null;
    startDate: string;
    endDate: string;
    archivedAt: string | null;
  }>;
  employees: Array<{
    id: string;
    name: string;
    lastName: string;
    employeeCode: string;
    color: string;
    status: EmployeeStatus;
    designationId: string;
    designationName: string;
    departmentId: string;
    departmentName: string;
    branchId: string | null;
    crewType: CrewType;
  }>;
  designations: Array<{
    id: string;
    name: string;
    color: string;
    category: string;
    isManagerial: boolean;
    /** Null = shared by every department. */
    departmentId: string | null;
    levelId: string | null;
    levelName: string | null;
    levelRank: number | null;
  }>;
  departments: Array<{ id: string; name: string; code: string; color: string }>;
  clients: Array<{ id: string; name: string }>;
  venues: Array<{ id: string; name: string; city: string | null; country: string | null }>;
  skills: Array<{ id: string; name: string; category: string }>;
  users: Array<{ id: string; name: string; email: string }>;
  roles: Array<{ id: string; key: string; name: string; rank: number }>;
  branches: Array<{ id: string; name: string; code: string; country: string | null; color: string; isActive: boolean }>;
  levels: Array<{ id: string; name: string; rank: number; color: string }>;
  visaTypes: Array<{
    id: string;
    name: string;
    country: string | null;
    validityDays: number | null;
    alertDays: number;
    allowedDays: number | null;
    isActive: boolean;
  }>;
  legends: Array<{
    id: string;
    code: string;
    name: string;
    color: string;
    category: LegendCategory;
    systemKey: string | null;
    isActive: boolean;
  }>;
  /** The viewer's departments and branches (null = all), so forms only offer what they may use. */
  crewScope: { departmentIds: string[] | null; branchIds: string[] | null };
};

export type AdminPayload = AdminData & {
  permissionCatalog: Array<{
    id: string;
    key: string;
    name: string;
    group: string;
    description: string | null;
  }>;
};

export type HistoryOptionsPayload = {
  users: Array<{ id: string; name: string }>;
  changeTypes: Array<{ type: ChangeType; count: number }>;
};

export type SettingsPayload = {
  workspace: {
    companyName: string;
    timezone: string;
    currency: string;
    weekStartsOn: number;
    workingDays: number[];
    dateFormat: string;
    sidebarCollapsed: boolean;
  };
  notifications: {
    conflictAlerts: boolean;
    assignmentChanges: boolean;
    dailyDigest: boolean;
    reminderDays: number;
  };
};

export type AuditLogEntry = {
  id: string;
  actorId: string | null;
  actorName: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  summary: string;
  createdAt: string;
};

export type AuditLogPayload = Paginated<AuditLogEntry>;
