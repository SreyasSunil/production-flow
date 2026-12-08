"use client";

import { ChartBarsSkeleton } from "@/components/skeletons";
import dynamic from "next/dynamic";

// Recharts is ~150 KB of JavaScript. Load it only when a chart is actually on screen,
// so pages (especially on phones) become usable before the charts arrive.
// Bars shaped like a chart while Recharts loads, so the card doesn't change height.
const placeholder = () => <ChartBarsSkeleton height={220} />;

export const VolumeChart = dynamic(() => import("@/components/charts").then((m) => m.VolumeChart), {
  ssr: false,
  loading: placeholder,
});
export const CompletedVolumeChart = dynamic(
  () => import("@/components/charts").then((m) => m.CompletedVolumeChart),
  { ssr: false, loading: placeholder },
);
export const StatusDonut = dynamic(() => import("@/components/charts").then((m) => m.StatusDonut), {
  ssr: false,
  loading: placeholder,
});
export const ChangeAreaChart = dynamic(() => import("@/components/charts").then((m) => m.ChangeAreaChart), {
  ssr: false,
  loading: placeholder,
});
export const AllocationBarChart = dynamic(
  () => import("@/components/charts").then((m) => m.AllocationBarChart),
  { ssr: false, loading: placeholder },
);
