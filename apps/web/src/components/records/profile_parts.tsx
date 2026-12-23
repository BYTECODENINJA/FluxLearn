"use client";

// Building blocks shared by the admin profile pages.

import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import type { Route } from "next";
import { Button } from "@/components/ui/button";
import { DataCard, EmptyState } from "@/components/data/data_card";
import { StatusPill } from "@/components/records/status_pil";
import { formatDate } from "@/lib/format";
import type { AttendanceStatus, AttendanceSummary } from "@/lib/me_data";

export function BackLink({ href, label }: { href: Route; label: string }) {
  return (
    <Button asChild variant="ghost" size="sm" className="-ml-2">
      <Link href={href}>
        <ChevronLeft /> {label}
      </Link>
    </Button>
  );
}

export function ProfileHeader({
  initials,
  title,
  subtitle,
  children,
}: {
  initials: string;
  title: string;
  subtitle?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-4">
        <span className="bg-primary/10 text-primary grid size-14 shrink-0 place-items-center rounded-full text-lg font-semibold">
          {initials}
        </span>
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-semibold tracking-tight">
            {title}
          </h1>
          {subtitle ? (
            <p className="text-muted-foreground text-sm">{subtitle}</p>
          ) : null}
        </div>
      </div>
      {children ? <div className="flex flex-wrap gap-2">{children}</div> : null}
    </div>
  );
}

export function DetailList({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="divide-y text-sm">
      {rows.map(([label, value]) => (
        <div
          key={label}
          className="flex items-start justify-between gap-4 px-5 py-3"
        >
          <dt className="text-muted-foreground shrink-0">{label}</dt>
          <dd className="min-w-0 text-right font-medium break-words">
            {value === null || value === undefined || value === "" ? (
              <span className="text-muted-foreground font-normal">—</span>
            ) : (
              value
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function LoadState({
  isLoading,
  isError,
  notFound,
  what,
  onRetry,
}: {
  isLoading: boolean;
  isError: boolean;
  notFound?: boolean;
  what: string;
  onRetry: () => void;
}) {
  if (isLoading) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="bg-card h-20 animate-pulse rounded-2xl border" />
        <div className="bg-card h-64 animate-pulse rounded-2xl border" />
      </div>
    );
  }
  if (notFound) {
    return (
      <DataCard>
        <EmptyState
          title={`This ${what} doesn't exist`}
          description="It may have been removed."
        />
      </DataCard>
    );
  }
  if (isError) {
    return (
      <DataCard>
        <EmptyState
          title={`This ${what} could not be loaded.`}
          action={
            <Button size="sm" variant="outline" onClick={onRetry}>
              Try again
            </Button>
          }
        />
      </DataCard>
    );
  }
  return null;
}

export function RecentAttendance({
  summary,
  records,
}: {
  summary: AttendanceSummary | null;
  records: { date: string; status: AttendanceStatus; note: string }[];
}) {
  return (
    <DataCard title="Attendance" description="Last 90 days.">
      {summary ? (
        <div className="grid grid-cols-2 gap-3 border-b p-5 sm:grid-cols-4">
          <Mini label="Rate" value={`${summary.rate}%`} />
          <Mini label="Present" value={summary.present} />
          <Mini label="Absent" value={summary.absent} />
          <Mini label="Late" value={summary.late} />
        </div>
      ) : null}
      {records.length === 0 ? (
        <EmptyState title="No attendance recorded" />
      ) : (
        <ul className="divide-y">
          {records.map((r) => (
            <li
              key={r.date}
              className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm"
            >
              <span>{formatDate(r.date)}</span>
              <span className="flex items-center gap-2">
                {r.note ? (
                  <span className="text-muted-foreground text-xs">
                    {r.note}
                  </span>
                ) : null}
                <StatusPill status={r.status} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </DataCard>
  );
}

function Mini({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-muted-foreground text-[11px] uppercase">{label}</p>
      <p className="text-lg font-semibold tabular-nums">{value}</p>
    </div>
  );
}

export function initialsOf(
  first: string | undefined,
  last: string | undefined
): string {
  return `${first?.[0] ?? ""}${last?.[0] ?? ""}`.toUpperCase() || "?";
}
