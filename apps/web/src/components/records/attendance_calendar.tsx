"use client";

// Month-at-a-glance attendance: summary tiles plus a calendar where each
// recorded school day shows its status. Works for a student's register
// (/student-records/:id/attendance) and an employee's (/me/staff-attendance).

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { api } from "@/lib/api_client";
import type { AttendanceStatus, AttendanceSummary } from "@/lib/me_data";
import { Button } from "@/components/ui/button";
import { DataCard, EmptyState } from "@/components/data/data_card";
import { StatTile } from "@/components/records/stat_tile";
import { cn } from "@/lib/utils";

interface Payload {
  records: { date: string; status: AttendanceStatus; note: string }[];
  summary: AttendanceSummary;
}

const DOT: Record<AttendanceStatus, string> = {
  present: "bg-success text-white",
  late: "bg-[var(--warning)] text-foreground",
  absent: "bg-destructive text-white",
  excused: "bg-[var(--info)] text-white",
};

const LETTER: Record<AttendanceStatus, string> = {
  present: "P",
  late: "L",
  absent: "A",
  excused: "E",
};

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function iso(d: Date) {
  return d.toISOString().slice(0, 10);
}

function monthBounds(year: number, month: number) {
  const from = new Date(Date.UTC(year, month, 1));
  const last = new Date(Date.UTC(year, month + 1, 0));
  const today = new Date();
  const todayUtc = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
  );
  return { from, to: last > todayUtc ? todayUtc : last, last };
}

export function AttendanceCalendar({
  path,
  queryKey,
  title = "Attendance",
  emptyHint = "No attendance has been recorded for this month.",
}: {
  /** API path that accepts ?from=&to= and returns { records, summary }. */
  path: string;
  queryKey: readonly unknown[];
  title?: string;
  emptyHint?: string;
}) {
  const now = new Date();
  const [cursor, setCursor] = useState({
    y: now.getUTCFullYear(),
    m: now.getUTCMonth(),
  });
  const { from, to, last } = monthBounds(cursor.y, cursor.m);
  const future = from > now;
  const q = useQuery({
    queryKey: [...queryKey, iso(from)],
    queryFn: () =>
      api.get<Payload>(path, { query: { from: iso(from), to: iso(to) } }),
    enabled: !future,
  });

  const byDay = new Map(
    (q.data?.records ?? []).map((r) => [r.date.slice(0, 10), r])
  );
  const lead = (from.getUTCDay() + 6) % 7; // Monday-first grid
  const days = last.getUTCDate();
  const label = new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(from);
  const s = q.data?.summary;
  const isThisMonth =
    cursor.y === now.getUTCFullYear() && cursor.m === now.getUTCMonth();

  const step = (delta: number) =>
    setCursor(({ y, m }) => {
      const d = new Date(Date.UTC(y, m + delta, 1));
      return { y: d.getUTCFullYear(), m: d.getUTCMonth() };
    });

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label="Attendance"
          value={s ? `${s.rate}%` : "—"}
          hint={s ? `${s.present + s.late} of ${s.total} days` : undefined}
          loading={q.isLoading}
          tone={
            s && s.total > 0
              ? s.rate >= 90
                ? "success"
                : s.rate >= 75
                  ? "warning"
                  : "destructive"
              : undefined
          }
        />
        <StatTile
          label="Present"
          value={s?.present ?? 0}
          loading={q.isLoading}
        />
        <StatTile label="Absent" value={s?.absent ?? 0} loading={q.isLoading} />
        <StatTile
          label="Late / excused"
          value={s ? `${s.late} / ${s.excused}` : "0 / 0"}
          loading={q.isLoading}
        />
      </div>

      <DataCard>
        <header className="flex items-center justify-between gap-2 border-b px-4 py-3">
          <h2 className="text-sm font-semibold">
            {title} ·{" "}
            <span className="text-muted-foreground font-normal">{label}</span>
          </h2>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => step(-1)}
              aria-label="Previous month"
            >
              <ChevronLeft className="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                setCursor({ y: now.getUTCFullYear(), m: now.getUTCMonth() })
              }
              disabled={isThisMonth}
            >
              This month
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => step(1)}
              aria-label="Next month"
              disabled={isThisMonth}
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>
        </header>
        {q.isError ? (
          <EmptyState
            title="Attendance could not be loaded."
            action={
              <Button
                size="sm"
                variant="outline"
                onClick={() => void q.refetch()}
              >
                Try again
              </Button>
            }
          />
        ) : (
          <div className="mx-auto w-full max-w-2xl p-3 sm:p-4">
            <div className="text-muted-foreground grid grid-cols-7 gap-1 pb-1 text-center text-[11px] font-medium">
              {WEEKDAYS.map((d) => (
                <span key={d}>{d}</span>
              ))}
            </div>
            <ol
              className="grid grid-cols-7 gap-1"
              aria-label={`Attendance for ${label}`}
            >
              {Array.from({ length: lead }).map((_, i) => (
                <li key={`lead-${i}`} aria-hidden />
              ))}
              {Array.from({ length: days }).map((_, i) => {
                const date = new Date(Date.UTC(cursor.y, cursor.m, i + 1));
                const rec = byDay.get(iso(date));
                return (
                  <li
                    key={i}
                    className={cn(
                      "flex h-12 flex-col items-center justify-center rounded-lg border text-xs sm:h-14",
                      rec ? "border-transparent" : "border-dashed",
                      q.isLoading && "animate-pulse"
                    )}
                    title={
                      rec
                        ? `${rec.status}${rec.note ? ` - ${rec.note}` : ""}`
                        : undefined
                    }
                  >
                    <span className="text-muted-foreground tabular-nums">
                      {i + 1}
                    </span>
                    {rec ? (
                      <span
                        className={cn(
                          "mt-0.5 grid size-5 place-items-center rounded-full text-[10px] font-semibold",
                          DOT[rec.status]
                        )}
                      >
                        {LETTER[rec.status]}
                        <span className="sr-only"> {rec.status}</span>
                      </span>
                    ) : null}
                  </li>
                );
              })}
            </ol>
            {!q.isLoading && (q.data?.records.length ?? 0) === 0 ? (
              <p className="text-muted-foreground pt-3 text-center text-sm">
                {emptyHint}
              </p>
            ) : null}
            <ul className="text-muted-foreground flex flex-wrap justify-center gap-x-4 gap-y-1 pt-3 text-xs">
              {(Object.keys(DOT) as AttendanceStatus[]).map((k) => (
                <li
                  key={k}
                  className="inline-flex items-center gap-1.5 capitalize"
                >
                  <span className={cn("size-2.5 rounded-full", DOT[k])} /> {k}
                </li>
              ))}
            </ul>
          </div>
        )}
      </DataCard>
    </div>
  );
}
