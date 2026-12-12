import { NextResponse, type NextRequest } from "next/server";
import { ZodError, type ZodType } from "zod";
import { AppError, ForbiddenError, NotFoundError, UnauthorizedError, ValidationError } from "@/lib/errors";
import { getCurrentUser, requirePermission, type AuthUser } from "@/lib/auth";

export type RouteContext = { params: Promise<Record<string, string>> };

export function json(data: unknown, init?: ResponseInit) {
  return NextResponse.json(data, init);
}

export function errorResponse(error: unknown) {
  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        error: {
          message: "Please check the highlighted fields.",
          code: "validation_error",
          details: error.issues.map((issue) => ({
            path: issue.path.join("."),
            message: issue.message,
          })),
        },
      },
      { status: 422 },
    );
  }
  if (error instanceof AppError) {
    return NextResponse.json(
      { error: { message: error.message, code: error.code, details: error.details } },
      { status: error.status },
    );
  }
  if (error instanceof ForbiddenError || (error as { status?: number })?.status === 403) {
    return NextResponse.json(
      { error: { message: error instanceof Error ? error.message : "Forbidden", code: "forbidden" } },
      { status: 403 },
    );
  }
  if (error instanceof UnauthorizedError) {
    return NextResponse.json(
      { error: { message: error.message, code: "unauthorized" } },
      { status: 401 },
    );
  }
  console.error("[api]", error);
  return NextResponse.json(
    { error: { message: "Something went wrong. Please try again.", code: "internal_error" } },
    { status: 500 },
  );
}

function assertSameOrigin(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (!origin) return;
  const allowed = new Set<string>([req.nextUrl.origin]);
  if (process.env.APP_ORIGIN) allowed.add(process.env.APP_ORIGIN);
  const host = req.headers.get("host");
  if (host) {
    const protocol = req.nextUrl.protocol.replace(":", "");
    allowed.add(`${protocol}://${host}`);
  }
  let normalized = origin;
  try {
    normalized = new URL(origin).origin;
  } catch {
    /* ignore */
  }
  if (!allowed.has(normalized)) {
    throw new ForbiddenError("Cross-origin request blocked.");
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A malformed `[id]` segment can never match a record: answer 404 instead of letting Postgres throw. */
async function assertValidIdParam(ctx: RouteContext | undefined) {
  const params = ctx?.params ? await ctx.params : undefined;
  const id = (params as { id?: unknown } | undefined)?.id;
  if (typeof id === "string" && !UUID_RE.test(id)) throw new NotFoundError();
}

type Handler = (req: NextRequest, ctx: RouteContext) => Promise<unknown>;

export function api(fn: Handler) {
  return async (req: NextRequest, ctx: RouteContext) => {
    try {
      if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) assertSameOrigin(req);
      await assertValidIdParam(ctx);
      const result = await fn(req, ctx);
      if (result instanceof Response) return result;
      return NextResponse.json(result ?? { ok: true });
    } catch (error) {
      return errorResponse(error);
    }
  };
}

export async function requireApiUser(options: { allowPendingPasswordChange?: boolean } = {}): Promise<AuthUser> {
  const user = await getCurrentUser();
  if (!user) throw new UnauthorizedError();
  // A temporary password set by an admin only unlocks "choose your own password" and "sign out".
  if (user.mustChangePassword && !options.allowPendingPasswordChange) {
    throw new AppError("Choose a new password before continuing.", 403, "password_change_required");
  }
  return user;
}

export async function requireApiPermission(key: string): Promise<AuthUser> {
  const user = await requireApiUser();
  requirePermission(user, key);
  return user;
}

export async function requireApiAnyPermission(keys: string[]): Promise<AuthUser> {
  const user = await requireApiUser();
  if (!keys.some((key) => user.permissions.includes(key))) {
    throw new ForbiddenError("You do not have permission to perform this action.");
  }
  return user;
}

export async function parseBody<T>(req: NextRequest, schema: ZodType<T>): Promise<T> {
  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    throw new ValidationError("Request body must be valid JSON.");
  }
  return schema.parse(payload);
}

/**
 * For PATCH routes built on `schema.partial()`. Zod 4 still applies `.default()` to fields left out
 * of a partial object, which would quietly reset them (status back to active, alert days to 30…).
 * This keeps only the top-level fields the caller actually sent.
 */
export async function parsePatch<T extends object>(req: NextRequest, schema: ZodType<T>): Promise<Partial<T>> {
  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    throw new ValidationError("Request body must be valid JSON.");
  }
  const parsed = schema.parse(payload) as Record<string, unknown>;
  const sent = payload && typeof payload === "object" ? new Set(Object.keys(payload)) : new Set<string>();
  return Object.fromEntries(Object.entries(parsed).filter(([key]) => sent.has(key))) as Partial<T>;
}

export function parseSearchParams<T>(req: NextRequest, schema: ZodType<T>): T {
  const params: Record<string, string> = {};
  req.nextUrl.searchParams.forEach((value, key) => {
    if (value !== "" && value !== "undefined" && value !== "null") params[key] = value;
  });
  return schema.parse(params);
}

export function csvResponse(filename: string, rows: (string | number | null | undefined)[][]) {
  const escape = (value: string | number | null | undefined) => {
    const text = value === null || value === undefined ? "" : String(value);
    if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
    return text;
  };
  const body = rows.map((row) => row.map(escape).join(",")).join("\r\n");
  return new Response(`\uFEFF${body}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
