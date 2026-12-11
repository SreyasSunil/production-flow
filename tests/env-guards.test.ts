import { afterEach, describe, expect, it, vi } from "vitest";
import { assertSeedAllowed } from "../scripts/env-guard";
import { assertServerConfig, authSecret } from "@/server/config";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

/** process.exit is replaced with a throw so the test runner survives and we can see it was called. */
function trapExit() {
  return vi.spyOn(process, "exit").mockImplementation(((code?: number) => {
    throw new Error(`exit:${code}`);
  }) as never);
}

describe("seed and reset guard", () => {
  it("stops before touching the database on live", () => {
    vi.stubEnv("APP_ENV", "live");
    const exit = trapExit();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(() => assertSeedAllowed("seed")).toThrow("exit:1");
    expect(() => assertSeedAllowed("reset")).toThrow("exit:1");
    expect(exit).toHaveBeenCalledWith(1);
  });

  it("lets local and demo seed sample data", () => {
    const exit = trapExit();
    for (const env of ["local", "demo", ""]) {
      vi.stubEnv("APP_ENV", env);
      expect(() => assertSeedAllowed("seed")).not.toThrow();
    }
    expect(exit).not.toHaveBeenCalled();
  });
});

describe("server start-up checks", () => {
  it("refuses to start live without a hosted database and a real secret", () => {
    vi.stubEnv("APP_ENV", "live");
    vi.stubEnv("DATABASE_URL", "");
    vi.stubEnv("AUTH_SECRET", "change-me-to-a-long-random-string-in-production");
    expect(() => assertServerConfig()).toThrow(/live environment is not safe to start/);
  });

  it("never falls back to a built-in session secret on live", () => {
    vi.stubEnv("APP_ENV", "live");
    vi.stubEnv("AUTH_SECRET", "");
    expect(() => authSecret()).toThrow(/AUTH_SECRET is required/);
    vi.stubEnv("APP_ENV", "local");
    expect(authSecret()).toBe("crewflow-dev-secret");
  });

  it("starts normally on a properly configured live environment", () => {
    vi.stubEnv("APP_ENV", "live");
    vi.stubEnv("DATABASE_URL", "postgres://db.example/crewflow");
    vi.stubEnv("AUTH_SECRET", "x".repeat(48));
    expect(() => assertServerConfig()).not.toThrow();
  });
});
