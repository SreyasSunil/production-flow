import { parseAppEnv, type AppEnv } from "../lib/env";

/** Secrets that must never be used outside a developer's machine. */
const KNOWN_DEV_SECRETS = new Set([
  "",
  "change-me",
  "changeme",
  "productionflow-dev-secret",
  "crewflow-dev-secret",
  "replace-with-a-long-random-string",
]);

export function serverAppEnv(): AppEnv {
  return parseAppEnv(process.env.APP_ENV ?? process.env.NEXT_PUBLIC_APP_ENV);
}

/**
 * Lists what is wrong with the configuration for a cloud environment. Live refuses to start
 * with any of these; Demo only gets the database check, so a demo can still run on defaults.
 */
export function configProblems(
  env: AppEnv = serverAppEnv(),
  source: Record<string, string | undefined> = process.env,
): string[] {
  if (env === "local") return [];
  const problems: string[] = [];
  const secret = (source.AUTH_SECRET ?? "").trim();
  if (!source.DATABASE_URL?.trim()) {
    // The embedded database is single-process and file-based: fine on a laptop, not for a hosted workspace.
    problems.push("DATABASE_URL must point to a hosted PostgreSQL database.");
  }
  if (env === "live") {
    if (KNOWN_DEV_SECRETS.has(secret) || secret.toLowerCase().startsWith("change-me")) {
      problems.push("AUTH_SECRET is missing or still a placeholder.");
    }
    else if (secret.length < 32) problems.push("AUTH_SECRET must be at least 32 characters.");
  }
  return problems;
}

export function assertServerConfig() {
  const env = serverAppEnv();
  const problems = configProblems(env);
  if (problems.length) {
    throw new Error(`[config] ${env} environment is not safe to start:\n - ${problems.join("\n - ")}`);
  }
}

/** The secret used to sign session tokens. Only local development may fall back to a fixed value. */
export function authSecret(): string {
  const secret = process.env.AUTH_SECRET?.trim();
  if (secret) return secret;
  if (serverAppEnv() === "live") throw new Error("[config] AUTH_SECRET is required in the live environment.");
  return "crewflow-dev-secret";
}
