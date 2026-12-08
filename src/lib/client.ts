export class ApiError extends Error {
  status: number;
  code: string;
  details?: Array<{ path?: string; message: string }>;

  constructor(
    message: string,
    status: number,
    code = "error",
    details?: Array<{ path?: string; message: string }>,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

type FetchOptions = Omit<RequestInit, "body"> & { body?: unknown };

export async function apiFetch<T>(path: string, options: FetchOptions = {}): Promise<T> {
  const { body, headers, ...rest } = options;
  const response = await fetch(path, {
    ...rest,
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    credentials: "same-origin",
  });

  if (!response.ok) {
    let payload: {
      error?: { message?: string; code?: string; details?: unknown };
    } = {};
    try {
      payload = await response.json();
    } catch {
      /* non-JSON error */
    }
    throw new ApiError(
      payload.error?.message ?? `Request failed (${response.status})`,
      response.status,
      payload.error?.code ?? "error",
      // Only field-level validation details are a list; conflict payloads are objects.
      Array.isArray(payload.error?.details) ? (payload.error.details as Array<{ path?: string; message: string }>) : undefined,
    );
  }

  if (response.status === 204) return undefined as T;
  const text = await response.text();
  if (!text) return undefined as T;
  return JSON.parse(text) as T;
}

export function toQuery(params: Record<string, string | number | boolean | null | undefined>) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined || value === "") continue;
    search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : "";
}

export const queryKeys = {
  me: ["me"] as const,
  lookups: ["lookups"] as const,
  overview: ["overview"] as const,
  projects: (filters: object) => ["projects", filters] as const,
  project: (id: string) => ["project", id] as const,
  employees: (filters: object) => ["employees", filters] as const,
  employee: (id: string) => ["employee", id] as const,
  assignments: (filters: object) => ["assignments", filters] as const,
  calendar: (filters: object) => ["calendar", filters] as const,
  history: (filters: object) => ["history", filters] as const,
  historyOptions: ["history-options"] as const,
  analytics: (filters: object) => ["analytics", filters] as const,
  admin: ["admin"] as const,
  notifications: ["notifications"] as const,
  savedViews: ["saved-views"] as const,
  availability: (filters: object) => ["availability", filters] as const,
  search: (term: string) => ["search", term] as const,
  settings: ["settings"] as const,
  audit: (filters: object) => ["audit", filters] as const,
};
