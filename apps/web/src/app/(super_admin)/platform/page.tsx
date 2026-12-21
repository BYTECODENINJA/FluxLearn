"use client";

import Link from "next/link";
import type { Route } from "next";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Clock,
  Pause,
  CheckCircle2,
  XCircle,
  TrendingUp,
} from "lucide-react";
import { api } from "@/lib/api_client";
import { SAMPLE_PLATFORM } from "@/lib/sample_data";
import { useSampleMode } from "@/providers/sample_mode";
import { useAuth } from "@/providers/auth_provider";
import { PageHeader } from "@/components/layout/page_header";
import { DataCard, EmptyState } from "@/components/data/data_card";
import { Button } from "@/components/ui/button";
import {
  SplitChart,
  TrendChart,
  fillRecentMonths,
} from "@/components/dashboard/charts";

interface StatsResponse {
  counts: {
    total: number;
    pending: number;
    active: number;
    suspended: number;
    rejected: number;
  };
  recentSignups: {
    id: string;
    name: string;
    type: string;
    status: "pending_approval" | "active" | "suspended" | "rejected";
    createdAt: string;
  }[];
  signupsByMonth?: { month: string; total: number }[];
}

const STATUS_BADGE: Record<
  StatsResponse["recentSignups"][number]["status"],
  string
> = {
  pending_approval: "bg-[var(--warning)]/15 text-foreground",
  active: "bg-[var(--success)]/15 text-success",
  suspended: "bg-[var(--destructive)]/15 text-danger",
  rejected: "bg-muted text-muted-foreground line-through",
};

const STATUS_LABEL: Record<
  StatsResponse["recentSignups"][number]["status"],
  string
> = {
  pending_approval: "Pending",
  active: "Active",
  suspended: "Suspended",
  rejected: "Rejected",
};

export default function PlatformOverviewPage() {
  const { user } = useAuth();
  const sample = useSampleMode();
  const stats = useQuery({
    queryKey: ["platform-stats"],
    queryFn: () => api.get<StatsResponse>("/platform/stats"),
    enabled: !sample.on,
  });
  const data = sample.on ? SAMPLE_PLATFORM : stats.data;
  const isLoading = sample.busy || (!sample.on && stats.isLoading);

  const counts = data?.counts;
  const hasPending = (counts?.pending ?? 0) > 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome${user ? `, ${user.firstName}` : ""}.`}
        description="Platform-wide overview of every school on fluxlearn."
      >
        <Button asChild size="sm">
          <Link href={"/platform/schools" as Route}>
            Open schools <ArrowRight className="ml-1" />
          </Link>
        </Button>
      </PageHeader>

      <section
        aria-label="Platform KPIs"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5"
      >
        <Kpi
          label="Total schools"
          value={counts?.total}
          icon={TrendingUp}
          tone="primary"
          loading={isLoading}
          href={"/platform/schools" as Route}
        />
        <Kpi
          label="Pending approval"
          value={counts?.pending}
          icon={Clock}
          tone="warning"
          loading={isLoading}
          highlighted={hasPending}
          href={"/platform/approvals" as Route}
        />
        <Kpi
          label="Active"
          value={counts?.active}
          icon={CheckCircle2}
          tone="success"
          loading={isLoading}
          href={"/platform/schools" as Route}
        />
        <Kpi
          label="Suspended"
          value={counts?.suspended}
          icon={Pause}
          tone="danger"
          loading={isLoading}
        />
        <Kpi
          label="Rejected"
          value={counts?.rejected}
          icon={XCircle}
          tone="muted"
          loading={isLoading}
        />
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <DataCard
          title="New schools"
          description="Applications opened in the last six months."
          className="lg:col-span-2"
        >
          <TrendChart
            data={fillRecentMonths(data?.signupsByMonth ?? [])}
            name="Schools"
            variant="bar"
          />
        </DataCard>
        <DataCard
          title="School status"
          description="Every school on the platform."
        >
          <SplitChart
            slices={[
              { name: "Active", value: counts?.active ?? 0 },
              { name: "Pending", value: counts?.pending ?? 0 },
              { name: "Suspended", value: counts?.suspended ?? 0 },
              { name: "Rejected", value: counts?.rejected ?? 0 },
            ]}
          />
        </DataCard>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <DataCard
          title="Pending approvals"
          description="Schools waiting on a decision."
          className="lg:col-span-1"
        >
          <div className="p-5">
            {isLoading ? (
              <div className="bg-muted h-8 w-24 animate-pulse rounded" />
            ) : hasPending ? (
              <>
                <p className="text-foreground text-4xl font-semibold tabular-nums">
                  {counts!.pending}
                </p>
                <p className="text-muted-foreground mt-1 text-sm">
                  {counts!.pending === 1 ? "school is" : "schools are"} awaiting
                  your review.
                </p>
                <Button asChild size="sm" className="mt-4">
                  <Link href={"/platform/approvals" as Route}>
                    Review queue <ArrowRight className="ml-1" />
                  </Link>
                </Button>
              </>
            ) : (
              <EmptyState
                title="You're all caught up"
                description="No schools are waiting on approval right now."
              />
            )}
          </div>
        </DataCard>

        <DataCard
          title="Recent signups"
          description="Latest applications and approved schools."
          className="lg:col-span-2"
        >
          {isLoading ? (
            <div className="divide-border divide-y">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex h-14 items-center gap-4 px-5">
                  <div className="bg-muted h-3 w-1/3 animate-pulse rounded" />
                  <div className="bg-muted h-3 w-1/5 animate-pulse rounded" />
                </div>
              ))}
            </div>
          ) : data && data.recentSignups.length > 0 ? (
            <ul className="divide-border divide-y">
              {data.recentSignups.map((s) => {
                const row = (
                  <>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{s.name}</p>
                      <p className="text-muted-foreground text-xs capitalize">
                        {s.type} · {new Date(s.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded px-2 py-0.5 text-xs ${STATUS_BADGE[s.status]}`}
                    >
                      {STATUS_LABEL[s.status]}
                    </span>
                  </>
                );
                return (
                  <li key={s.id}>
                    {/* Sample schools have no details page on the server. */}
                    {sample.on ? (
                      <div className="flex items-center justify-between gap-4 px-5 py-3">
                        {row}
                      </div>
                    ) : (
                      <Link
                        href={`/platform/schools/${s.id}` as Route}
                        className="hover:bg-muted/40 flex items-center justify-between gap-4 px-5 py-3 transition-colors"
                      >
                        {row}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState
              title="No schools yet"
              description="Signups will appear here."
            />
          )}
        </DataCard>
      </div>
    </div>
  );
}

const TONE_STYLE: Record<string, { bg: string; text: string; ring: string }> = {
  primary: {
    bg: "bg-primary/10",
    text: "text-primary",
    ring: "ring-primary/20",
  },
  warning: {
    bg: "bg-[var(--warning)]/15",
    text: "text-foreground",
    ring: "ring-[var(--warning)]/30",
  },
  success: {
    bg: "bg-[var(--success)]/15",
    text: "text-success",
    ring: "ring-[var(--success)]/30",
  },
  danger: {
    bg: "bg-[var(--destructive)]/15",
    text: "text-danger",
    ring: "ring-[var(--destructive)]/30",
  },
  muted: { bg: "bg-muted", text: "text-muted-foreground", ring: "ring-border" },
};

function Kpi({
  label,
  value,
  icon: Icon,
  tone,
  loading,
  highlighted,
  href,
}: {
  label: string;
  value: number | undefined;
  icon: React.ComponentType<{ className?: string }>;
  tone: "primary" | "warning" | "success" | "danger" | "muted";
  loading: boolean;
  highlighted?: boolean;
  href?: Route;
}) {
  const t = TONE_STYLE[tone]!;
  const className = `border-border bg-card block rounded-2xl border p-4 shadow-sm ${highlighted ? `ring-2 ${t.ring}` : ""}`;
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
          {label}
        </span>
        <span
          className={`grid size-7 place-items-center rounded-md ${t.bg} ${t.text}`}
        >
          <Icon className="size-4" />
        </span>
      </div>
      <p className="mt-2 text-3xl font-semibold tabular-nums">
        {loading ? (
          <span className="bg-muted inline-block h-7 w-10 animate-pulse rounded" />
        ) : (
          (value ?? 0)
        )}
      </p>
    </>
  );
  if (!href) return <div className={className}>{body}</div>;
  return (
    <Link
      href={href}
      className={`${className} hover:border-primary/40 transition-colors`}
    >
      {body}
    </Link>
  );
}
