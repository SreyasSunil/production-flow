import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "@/components/providers";
import { themeScript } from "@/components/theme";
import { ConsoleSignature, Splash } from "@/components/brand";

export const metadata: Metadata = {
  title: {
    default: "ProductionFlow — Production team scheduling",
    template: "%s · ProductionFlow",
  },
  description:
    "ProductionFlow is a simple scheduling calendar for production managers and coordinators, with an immutable assignment history.",
  applicationName: "ProductionFlow",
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
