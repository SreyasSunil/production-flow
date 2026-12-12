import { useQuery } from "@tanstack/react-query";
import { apiFetch, queryKeys, toQuery } from "@/lib/client";
import type {
  AdminPayload,
  AnalyticsPayload,
  AssignmentRow,
  AuditLogPayload,
  AvailabilityRow,
  BoardPayload,
  TravelAlerts,
  TripRow,
  CalendarPayload,
  EmployeeDetail,
  ExpiringDocumentRow,
  ExpiringVisaRow,
  EmployeeSummary,
  HistoryEvent,
  HistoryOptionsPayload,
  LookupsPayload,
  OverviewStats,
  Paginated,
  ProjectDetail,
  ProjectSummary,
  SettingsPayload,
} from "@/lib/types";

export type FilterValues = Record<string, string | number | boolean | null | undefined>;

export function useLookups() {
  return useQuery({
    queryKey: queryKeys.lookups,
    queryFn: () => apiFetch<LookupsPayload>("/api/lookups"),
    staleTime: 5 * 60_000,
  });
}

export function useOverview() {
  return useQuery({
    queryKey: queryKeys.overview,
    queryFn: () => apiFetch<OverviewStats>("/api/overview"),
    staleTime: 30_000,
  });
}

export function useProjects(filters: FilterValues) {
  return useQuery({
    queryKey: queryKeys.projects(filters),
    queryFn: () => apiFetch<Paginated<ProjectSummary>>(`/api/projects${toQuery(filters)}`),
    placeholderData: (previous) => previous,
  });
}

export function useProject(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.project(id ?? ""),
    queryFn: () => apiFetch<ProjectDetail>(`/api/projects/${id}`),
    enabled: !!id,
  });
}

export function useEmployees(filters: FilterValues) {
  return useQuery({
    queryKey: queryKeys.employees(filters),
    queryFn: () => apiFetch<Paginated<EmployeeSummary>>(`/api/employees${toQuery(filters)}`),
    placeholderData: (previous) => previous,
  });
}

export function useEmployee(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.employee(id ?? ""),
    queryFn: () => apiFetch<EmployeeDetail>(`/api/employees/${id}`),
    enabled: !!id,
  });
}

export function useExpiringDocuments(days?: number) {
  return useQuery({
    queryKey: ["documents-expiring", days ?? "default"],
    queryFn: () =>
      apiFetch<{ days: number; items: ExpiringDocumentRow[] }>(`/api/documents/expiring${toQuery({ days })}`),
  });
}

export function useBoard(filters: Record<string, string | number | undefined>) {
  return useQuery({
    queryKey: ["board", filters],
    queryFn: () => apiFetch<BoardPayload>(`/api/board?${toSearch(filters)}`),
    placeholderData: (previous) => previous,
  });
}

export function useTrips(filters: Record<string, string | undefined>) {
  return useQuery({
    queryKey: ["trips", filters],
    queryFn: () => apiFetch<{ items: TripRow[] }>(`/api/trips?${toSearch(filters)}`),
  });
}

export function useTravelAlerts() {
  return useQuery({
    queryKey: ["travel-alerts"],
    queryFn: () => apiFetch<TravelAlerts>("/api/trips/alerts"),
  });
}

function toSearch(filters: Record<string, string | number | undefined>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  return params.toString();
}

export function useExpiringVisas() {
  return useQuery({
    queryKey: ["visas-expiring"],
    queryFn: () => apiFetch<{ items: ExpiringVisaRow[] }>("/api/visas/expiring"),
  });
}

export function useAssignments(filters: FilterValues) {
  return useQuery({
    queryKey: queryKeys.assignments(filters),
    queryFn: () => apiFetch<Paginated<AssignmentRow>>(`/api/assignments${toQuery(filters)}`),
    placeholderData: (previous) => previous,
  });
}

export function useCalendar(filters: FilterValues, enabled = true) {
  return useQuery({
    queryKey: queryKeys.calendar(filters),
    queryFn: () => apiFetch<CalendarPayload>(`/api/calendar${toQuery(filters)}`),
    enabled,
    placeholderData: (previous) => previous,
  });
}

export function useHistory(filters: FilterValues) {
  return useQuery({
    queryKey: queryKeys.history(filters),
    queryFn: () => apiFetch<Paginated<HistoryEvent>>(`/api/history${toQuery(filters)}`),
    placeholderData: (previous) => previous,
  });
}

export function useHistoryOptions() {
  return useQuery({
    queryKey: queryKeys.historyOptions,
    queryFn: () => apiFetch<HistoryOptionsPayload>("/api/history/options"),
    staleTime: 5 * 60_000,
  });
}

export function useAnalytics(filters: FilterValues) {
  return useQuery({
    queryKey: queryKeys.analytics(filters),
    queryFn: () => apiFetch<AnalyticsPayload>(`/api/analytics${toQuery(filters)}`),
    placeholderData: (previous) => previous,
  });
}

export function useAdmin(options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: queryKeys.admin,
    queryFn: () => apiFetch<AdminPayload>("/api/admin"),
    enabled: options.enabled ?? true,
    staleTime: 60_000,
  });
}

export function useAvailability(filters: FilterValues) {
  return useQuery({
    queryKey: queryKeys.availability(filters),
    queryFn: () => apiFetch<{ items: AvailabilityRow[] }>(`/api/availability${toQuery(filters)}`),
  });
}

export function useSettings() {
  return useQuery({
    queryKey: queryKeys.settings,
    queryFn: () => apiFetch<SettingsPayload>("/api/settings"),
  });
}

export function useAuditLogs(filters: FilterValues, enabled = true) {
  return useQuery({
    queryKey: queryKeys.audit(filters),
    queryFn: () => apiFetch<AuditLogPayload>(`/api/admin/audit${toQuery(filters)}`),
    enabled,
    placeholderData: (previous) => previous,
  });
}
