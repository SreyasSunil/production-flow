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
  status: EmployeeStatus;
  employmentType: string;
  weeklyCapacityHours: number;
  location: string | null;
  timezone: string;
  hireDate: string | null;
  avatarColor: string;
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
  /** Masked (e.g. "•••• 4821") unless the viewer has employees.view_sensitive. */
  number: string | null;
  numberMasked: boolean;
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
  type: "overlap" | "availability" | "inactive_employee" | "outside_project" | "role_mismatch";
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
  }>;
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
  }>;
  designations: Array<{
    id: string;
    name: string;
    color: string;
    category: string;
    isManagerial: boolean;
  }>;
  departments: Array<{ id: string; name: string; code: string; color: string }>;
  clients: Array<{ id: string; name: string }>;
  venues: Array<{ id: string; name: string; city: string | null }>;
  skills: Array<{ id: string; name: string; category: string }>;
  users: Array<{ id: string; name: string; email: string }>;
  roles: Array<{ id: string; key: string; name: string; rank: number }>;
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
