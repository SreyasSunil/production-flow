import { parseAppEnv } from "../src/lib/env";

/**
 * Seeding and resetting replace data with samples. That is the point on Local and Demo, and a
 * disaster on Live, so both scripts stop here before touching the database.
 */
export function assertSeedAllowed(script: "seed" | "reset" | "demo") {
  const env = parseAppEnv(process.env.APP_ENV);
  if (env === "live") {
    console.error(
      `[${script}] Refusing to run: APP_ENV is "live". Sample data and resets are only for local and demo. ` +
        "A live workspace is created through the /setup page on first visit.",
    );
    process.exit(1);
  }
}
