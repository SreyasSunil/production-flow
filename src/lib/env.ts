/**
 * Which environment this build runs in.
 *
 *   local — a developer's machine (embedded database, sample data)
 *   demo  — shared cloud copy for testing and showing people; data can be reset
 *   live  — the real company workspace; must be production-ready and secure
 *
 * Set APP_ENV when building and running. next.config.ts copies it into
 * NEXT_PUBLIC_APP_ENV so the browser can show the right badge; scripts (seed,
 * reset) read APP_ENV directly.
 */
export type AppEnv = "local" | "demo" | "live";

export function parseAppEnv(value: string | undefined | null): AppEnv {
  const normalized = (value ?? "").trim().toLowerCase();
  if (normalized === "demo" || normalized === "staging") return "demo";
  if (normalized === "live" || normalized === "production" || normalized === "prod") return "live";
  return "local";
}

// NEXT_PUBLIC_ values are inlined at build time; APP_ENV covers scripts and the server at runtime.
export const APP_ENV: AppEnv = parseAppEnv(process.env.NEXT_PUBLIC_APP_ENV ?? process.env.APP_ENV);

export const ENV_LABEL: Record<AppEnv, string> = {
  local: "Local",
  demo: "Demo",
  live: "Live",
};
