// Build-time app details, injected by next.config.ts from package.json.
export const APP_NAME = "ProductionFlow";
export const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? "dev";
export const APP_BUILD_DATE = process.env.NEXT_PUBLIC_BUILD_DATE ?? "";
export const APP_AUTHOR = "Sreyas";

export function formatBuildDate(iso: string = APP_BUILD_DATE) {
  if (!iso) return "local build";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "local build";
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}
