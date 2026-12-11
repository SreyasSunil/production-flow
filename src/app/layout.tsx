import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "@/components/providers";
import { themeScript } from "@/components/theme";
import { ConsoleSignature, Splash } from "@/components/brand";
import { APP_NAME } from "@/lib/app-info";
import { APP_ENV } from "@/lib/env";

// "[Demo]" in the tab title stops people mixing up the demo and the real workspace.
const TITLE_PREFIX = APP_ENV === "demo" ? "[Demo] " : "";

export const metadata: Metadata = {
  title: {
    default: `${TITLE_PREFIX}${APP_NAME} — Crew scheduling and management`,
    template: `${TITLE_PREFIX}%s · ${APP_NAME}`,
  },
  description: `${APP_NAME} is simple crew scheduling and management: a day-by-day crew schedule, document and visa expiry dates, and a full change history.`,
  applicationName: APP_NAME,
};

export const viewport: Viewport = {
  themeColor: "#f5f6fa",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Applies the saved theme before first paint (no white flash in dark mode). */}
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-screen antialiased">
        <Splash />
        <ConsoleSignature />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
