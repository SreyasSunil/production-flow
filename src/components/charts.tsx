"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { PROJECT_STATUS_META, type ProjectStatus } from "@/lib/constants";

const AXIS = { fontSize: 10, fill: "#94a3b8" } as const;

function ChartTooltip({
  active,
  payload,
  label,
  suffix,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number | string; color?: string }>;
  label?: string;
  suffix?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs shadow-lg">
      {label ? <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</div> : null}
      <div className="flex flex-col gap-0.5">
        {payload.map((item, index) => (
          <div key={index} className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: item.color }} />
            <span className="capitalize text-slate-500">{item.name}</span>
            <span className="ml-auto font-semibold text-slate-800">
              {item.value}
              {suffix ?? ""}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function VolumeChart({
  data,
  height = 220,
}: {
  data: Array<{ month: string; projects: number; assignments: number }>;
  height?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 4, right: 4, left: -22, bottom: 0 }} barGap={2}>
        <CartesianGrid vertical={false} stroke="#eef2f7" />
        <XAxis dataKey="month" tick={AXIS} tickLine={false} axisLine={false} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} width={36} />
        <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(99,102,241,0.06)" }} />
        <Bar dataKey="projects" name="Projects" fill="#c7d2fe" radius={[4, 4, 0, 0]} maxBarSize={22} />
        <Bar dataKey="assignments" name="Assignments" fill="#4f46e5" radius={[4, 4, 0, 0]} maxBarSize={22} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function CompletedVolumeChart({
  data,
  height = 220,
}: {
  data: Array<{ month: string; projects: number; assignments: number; completed: number }>;
  height?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 4, right: 4, left: -22, bottom: 0 }} barGap={2}>
        <CartesianGrid vertical={false} stroke="#eef2f7" />
        <XAxis dataKey="month" tick={AXIS} tickLine={false} axisLine={false} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} width={36} />
        <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(99,102,241,0.06)" }} />
        <Bar dataKey="projects" name="Projects" fill="#c7d2fe" radius={[4, 4, 0, 0]} maxBarSize={20} />
        <Bar dataKey="assignments" name="Assignments" fill="#6366f1" radius={[4, 4, 0, 0]} maxBarSize={20} />
        <Bar dataKey="completed" name="Completed" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={20} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function StatusDonut({
  data,
  height = 200,
}: {
  data: Array<{ status: ProjectStatus; count: number }>;
  height?: number;
}) {
  const total = data.reduce((sum, item) => sum + item.count, 0);
  return (
    <div className="flex items-center gap-4">
      <div className="relative" style={{ width: height, height }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="count"
              nameKey="status"
              innerRadius="62%"
              outerRadius="92%"
              paddingAngle={2}
              stroke="none"
            >
              {data.map((entry) => (
                <Cell key={entry.status} fill={PROJECT_STATUS_META[entry.status]?.hex ?? "#94a3b8"} />
              ))}
            </Pie>
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const item = payload[0];
                const status = item.payload?.status as ProjectStatus;
                return (
                  <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs shadow-lg">
                    <span className="font-medium text-slate-800">
                      {PROJECT_STATUS_META[status]?.label ?? status}
                    </span>
                    <span className="ml-2 text-slate-500">{item.value}</span>
                  </div>
                );
              }}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xl font-semibold text-slate-900">{total}</span>
          <span className="text-[10px] text-slate-400">projects</span>
        </div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {data.map((item) => (
          <div key={item.status} className="flex items-center gap-2 text-[11px]">
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: PROJECT_STATUS_META[item.status]?.hex }}
            />
            <span className="truncate text-slate-500">{PROJECT_STATUS_META[item.status]?.label}</span>
            <span className="ml-auto font-semibold text-slate-700">{item.count}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ChangeAreaChart({
  data,
  height = 160,
}: {
  data: Array<{ date: string; count: number }>;
  height?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 4, right: 4, left: -28, bottom: 0 }}>
        <defs>
          <linearGradient id="changeFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6366f1" stopOpacity={0.28} />
            <stop offset="100%" stopColor="#6366f1" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke="#eef2f7" />
        <XAxis dataKey="date" tick={AXIS} tickLine={false} axisLine={false} minTickGap={24} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} width={36} />
        <Tooltip content={<ChartTooltip suffix=" changes" />} />
        <Area
          type="monotone"
          dataKey="count"
          name="Changes"
          stroke="#6366f1"
          strokeWidth={2}
          fill="url(#changeFill)"
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function AllocationBarChart({
  data,
  height = 240,
}: {
  data: Array<{ name: string; count: number; color?: string }>;
  height?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 12, left: 4, bottom: 0 }}>
        <CartesianGrid horizontal={false} stroke="#eef2f7" />
        <XAxis type="number" tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} />
        <YAxis
          type="category"
          dataKey="name"
          tick={{ fontSize: 10, fill: "#64748b" }}
          tickLine={false}
          axisLine={false}
          width={104}
        />
        <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(99,102,241,0.06)" }} />
        <Bar dataKey="count" name="Assignments" radius={[0, 4, 4, 0]} maxBarSize={16}>
          {data.map((entry, index) => (
            <Cell key={index} fill={entry.color ?? "#6366f1"} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
