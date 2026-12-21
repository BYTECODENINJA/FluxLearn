"use client";

import { useHydrated } from "@/hooks/use_hydrated";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
];

const tooltipStyle = {
  background: "var(--card)",
  border: "1px solid var(--border)",
  borderRadius: 12,
  fontSize: 12,
};

export interface TrendPoint {
  label: string;
  total: number;
}

export function TrendChart({
  data,
  name,
  variant = "area",
}: {
  data: TrendPoint[];
  name: string;
  variant?: "area" | "bar";
}) {
  const ready = useChartReady();
  if (!ready) return <ChartSkeleton />;
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        {variant === "bar" ? (
          <BarChart
            data={data}
            margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
          >
            <XAxis
              dataKey="label"
              tick={{ fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              allowDecimals={false}
              tick={{ fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              width={32}
            />
            <Tooltip contentStyle={tooltipStyle} />
            <Bar
              dataKey="total"
              name={name}
              fill="var(--chart-1)"
              radius={[8, 8, 0, 0]}
            />
          </BarChart>
        ) : (
          <AreaChart
            data={data}
            margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
          >
            <XAxis
              dataKey="label"
              tick={{ fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tick={{ fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              width={40}
            />
            <Tooltip contentStyle={tooltipStyle} />
            <Area
              type="monotone"
              dataKey="total"
              name={name}
              stroke="var(--chart-1)"
              fill="var(--chart-1)"
              fillOpacity={0.18}
              strokeWidth={2}
            />
          </AreaChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}

export function SplitChart({
  slices,
}: {
  slices: { name: string; value: number }[];
}) {
  const ready = useChartReady();
  const shown = slices.filter((slice) => slice.value > 0);
  if (!ready) return <ChartSkeleton />;
  if (shown.length === 0) {
    return (
      <p className="text-muted-foreground px-5 py-10 text-sm">
        Nothing to chart yet.
      </p>
    );
  }
  return (
    <div>
      <div className="h-52 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={shown}
              dataKey="value"
              nameKey="name"
              innerRadius={52}
              outerRadius={76}
              paddingAngle={3}
            >
              {shown.map((slice, index) => (
                <Cell key={slice.name} fill={COLORS[index % COLORS.length]} />
              ))}
            </Pie>
            <Tooltip contentStyle={tooltipStyle} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 px-4 pb-4 text-xs">
        {shown.map((slice, index) => (
          <li
            key={slice.name}
            className="text-muted-foreground inline-flex items-center gap-1.5"
          >
            <span
              className="size-2 rounded-full"
              style={{ background: COLORS[index % COLORS.length] }}
            />
            {slice.name}
            <span className="text-foreground font-medium tabular-nums">
              {slice.value}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Recharts measures the DOM, so charts render only after hydration.
function useChartReady(): boolean {
  return useHydrated();
}

function ChartSkeleton() {
  return <div className="bg-muted mx-5 my-4 h-52 animate-pulse rounded-xl" />;
}

export function fillRecentDays(
  rows: { day: string; total: number }[],
  days: number
): TrendPoint[] {
  const totals = new Map(rows.map((row) => [row.day, row.total]));
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCDate(start.getUTCDate() - (days - 1));
  const points: TrendPoint[] = [];
  for (let i = 0; i < days; i += 1) {
    const date = new Date(start);
    date.setUTCDate(start.getUTCDate() + i);
    const key = date.toISOString().slice(0, 10);
    points.push({
      label: date.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      }),
      total: totals.get(key) ?? 0,
    });
  }
  return points;
}

export function fillRecentMonths(
  rows: { month: string; total: number }[]
): TrendPoint[] {
  const totals = new Map(rows.map((row) => [row.month, row.total]));
  const now = new Date();
  const points: TrendPoint[] = [];
  for (let i = 5; i >= 0; i -= 1) {
    const date = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)
    );
    const key = date.toISOString().slice(0, 7);
    points.push({
      label: date.toLocaleDateString("en-US", {
        month: "short",
        timeZone: "UTC",
      }),
      total: totals.get(key) ?? 0,
    });
  }
  return points;
}
