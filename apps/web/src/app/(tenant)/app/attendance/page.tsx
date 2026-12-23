"use client";

import { useMemo, type ReactElement } from "react";
import { useSyncedState } from "@/hooks/use_synced_state";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
} from "lucide-react";
import { api } from "@/lib/api_client";
import { PageHeader } from "@/components/layout/page_header";
import { DataCard, EmptyState } from "@/components/data/data_card";
import { StatTile } from "@/components/records/stat_tile";
import { Can, useCan } from "@/components/permissions/can";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { env } from "@/lib/env";
import { errorMessage, todayISO } from "@/lib/form";
import { formatDate } from "@/lib/format";
import { useListParams } from "@/lib/use_list_params";
import { useSampleMode } from "@/providers/sample_mode";
import { cn } from "@/lib/utils";

type Status = "present" | "absent" | "late" | "excused";

interface RosterEntry {
  studentId: string;
  admissionNumber: string;
  rollNumber: string | null;
  firstName: string;
  lastName: string;
  status: Status | null;
  note: string;
}

interface AttendanceResponse {
  date: string;
  sectionId: string;
  roster: RosterEntry[];
}

interface SaveResponse {
  date: string;
  sectionId: string;
  upserted: number;
  modified: number;
  total: number;
}

interface SectionSummary {
  sectionId: string;
  sectionName: string;
  classId: string;
  className: string;
  enrolled: number;
  marked: number;
  present: number;
  absent: number;
  late: number;
  excused: number;
}

interface SummaryResponse {
  date: string;
  totals: {
    sections: number;
    sectionsComplete: number;
    enrolled: number;
    marked: number;
    present: number;
    absent: number;
    late: number;
    excused: number;
  };
  sections: SectionSummary[];
}

const STATUS_OPTIONS: Status[] = ["present", "absent", "late", "excused"];

const STATUS_LABEL: Record<Status, string> = {
  present: "Present",
  absent: "Absent",
  late: "Late",
  excused: "Excused",
};

// Tinted fill + coloured border keeps text at full contrast in both themes.
const STATUS_ACTIVE: Record<Status, string> = {
  present: "border-success bg-success/15",
  absent: "border-destructive bg-destructive/15",
  late: "border-warning bg-warning/20",
  excused: "border-info bg-info/15",
};

const URL_KEYS = ["date", "section"] as const;

function shiftDay(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export default function AttendancePage(): ReactElement {
  const url = useListParams(URL_KEYS);
  const today = todayISO();
  const date = /^\d{4}-\d{2}-\d{2}$/u.test(url.values.date)
    ? url.values.date
    : today;
  const sectionId = url.values.section;
  const sample = useSampleMode();

  const summary = useQuery({
    queryKey: ["attendance-summary", date, sample.on ? "demo" : "live"],
    queryFn: () =>
      api.get<SummaryResponse>("/attendance/summary", { query: { date } }),
    staleTime: 30_000,
  });
  const selected =
    summary.data?.sections.find((s) => s.sectionId === sectionId) ?? null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Student attendance"
        description="Take the register for each section, every school day."
      >
        <Can permission="report:export">
          {sectionId ? (
            <a
              href={`${env.API_BASE_URL}/reports/attendance/export.csv?from=${date.slice(0, 7)}-01&to=${date}&sectionId=${sectionId}`}
              target="_blank"
              rel="noopener noreferrer"
              className="border-border hover:bg-muted inline-flex h-9 items-center gap-2 rounded-md border px-3 text-sm font-medium"
            >
              <Download className="size-4" aria-hidden /> Month to date (CSV)
            </a>
          ) : null}
        </Can>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Previous day"
          onClick={() =>
            url.set({ date: shiftDay(date, -1), section: sectionId })
          }
        >
          <ChevronLeft aria-hidden />
        </Button>
        <label htmlFor="attendance-date" className="sr-only">
          Date
        </label>
        <Input
          id="attendance-date"
          type="date"
          value={date}
          max={today}
          onChange={(e) =>
            e.target.value &&
            url.set({ date: e.target.value, section: sectionId })
          }
          className="w-auto"
        />
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Next day"
          disabled={date >= today}
          onClick={() =>
            url.set({ date: shiftDay(date, 1), section: sectionId })
          }
        >
          <ChevronRight aria-hidden />
        </Button>
        {date !== today ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-10"
            onClick={() => url.set({ date: "", section: sectionId })}
          >
            Today
          </Button>
        ) : null}
        <p className="text-muted-foreground ml-auto text-sm">
          {formatDate(date)}
        </p>
      </div>

      {sectionId ? (
        <Register
          key={`${date}-${sectionId}`}
          date={date}
          sectionId={sectionId}
          label={
            selected
              ? `${selected.className} · ${selected.sectionName}`
              : "Section"
          }
          onBack={() => url.set({ date: url.values.date, section: "" })}
        />
      ) : (
        <Overview
          summary={summary.data}
          isLoading={summary.isLoading}
          isError={summary.isError}
          onRetry={() => void summary.refetch()}
          onOpen={(id) => url.set({ date: url.values.date, section: id })}
        />
      )}
    </div>
  );
}

function Overview({
  summary,
  isLoading,
  isError,
  onRetry,
  onOpen,
}: {
  summary: SummaryResponse | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  onOpen: (sectionId: string) => void;
}) {
  if (isLoading) {
    return (
      <div
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
        aria-busy="true"
      >
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="bg-card h-28 animate-pulse rounded-2xl border"
          />
        ))}
      </div>
    );
  }
  if (isError || !summary) {
    return (
      <DataCard>
        <div
          role="alert"
          className="flex flex-col items-center gap-3 px-6 py-12 text-center"
        >
          <p className="text-sm font-medium">
            The attendance overview could not be loaded.
          </p>
          <Button size="sm" variant="outline" onClick={onRetry}>
            Try again
          </Button>
        </div>
      </DataCard>
    );
  }
  if (summary.sections.length === 0) {
    return (
      <DataCard>
        <EmptyState
          title="No sections to take attendance for"
          description="Admins: create classes and sections for the current academic year. Teachers: ask an admin to assign you to a section."
          action={
            <Can permission="class:create">
              <Button asChild size="sm">
                <Link href="/app/classes">Set up classes</Link>
              </Button>
            </Can>
          }
        />
      </DataCard>
    );
  }

  const t = summary.totals;
  return (
    <div className="flex flex-col gap-6">
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatTile
          label="Sections done"
          value={`${t.sectionsComplete}/${t.sections}`}
        />
        <StatTile label="Present" value={t.present} tone="success" />
        <StatTile label="Absent" value={t.absent} tone="destructive" />
        <StatTile label="Late" value={t.late} tone="warning" />
        <StatTile
          label="Not marked"
          value={Math.max(0, t.enrolled - t.marked)}
          className="col-span-2 lg:col-span-1"
        />
      </section>

      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {summary.sections.map((s) => {
          const complete = s.enrolled > 0 && s.marked >= s.enrolled;
          const started = s.marked > 0;
          return (
            <li key={s.sectionId}>
              <button
                type="button"
                onClick={() => onOpen(s.sectionId)}
                className="bg-card hover:border-primary/50 focus-visible:ring-ring flex w-full flex-col gap-3 rounded-2xl border p-4 text-left shadow-sm transition-colors outline-none focus-visible:ring-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium">
                      {s.className} · {s.sectionName}
                    </p>
                    <p className="text-muted-foreground text-xs">
                      {s.enrolled} student{s.enrolled === 1 ? "" : "s"}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "shrink-0 rounded-full border px-2 py-0.5 text-xs font-medium",
                      s.enrolled === 0
                        ? "text-muted-foreground"
                        : complete
                          ? "border-success bg-success/15"
                          : started
                            ? "border-warning bg-warning/20"
                            : "border-destructive bg-destructive/10"
                    )}
                  >
                    {s.enrolled === 0
                      ? "No students"
                      : complete
                        ? "Done"
                        : started
                          ? `${s.marked}/${s.enrolled} marked`
                          : "Not taken"}
                  </span>
                </div>
                <div
                  className="bg-muted flex h-2 overflow-hidden rounded-full"
                  aria-hidden
                >
                  {s.enrolled > 0 ? (
                    <>
                      <span
                        className="bg-success"
                        style={{ width: `${(s.present / s.enrolled) * 100}%` }}
                      />
                      <span
                        className="bg-destructive"
                        style={{ width: `${(s.absent / s.enrolled) * 100}%` }}
                      />
                      <span
                        className="bg-warning"
                        style={{ width: `${(s.late / s.enrolled) * 100}%` }}
                      />
                      <span
                        className="bg-info"
                        style={{ width: `${(s.excused / s.enrolled) * 100}%` }}
                      />
                    </>
                  ) : null}
                </div>
                <p className="text-muted-foreground text-xs">
                  {s.present} present · {s.absent} absent · {s.late} late ·{" "}
                  {s.excused} excused
                </p>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Register({
  date,
  sectionId,
  label,
  onBack,
}: {
  date: string;
  sectionId: string;
  label: string;
  onBack: () => void;
}) {
  const qc = useQueryClient();
  const can = useCan();
  const canMark = can("attendance:mark");
  const sample = useSampleMode();

  const roster = useQuery({
    queryKey: ["attendance", date, sectionId, sample.on ? "demo" : "live"],
    queryFn: () =>
      api.get<AttendanceResponse>("/attendance", {
        query: { date, sectionId },
      }),
    // Don't let a background refetch discard unsaved register edits.
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });

  const [entries, setEntries] = useSyncedState<
    AttendanceResponse | undefined,
    RosterEntry[]
  >(roster.data, (data) => (data?.roster ?? []).map((r) => ({ ...r })));

  const marked = useMemo(
    () =>
      entries.filter(
        (r): r is RosterEntry & { status: Status } => r.status !== null
      ),
    [entries]
  );
  const counts = useMemo(() => {
    const c: Record<Status, number> = {
      present: 0,
      absent: 0,
      late: 0,
      excused: 0,
    };
    for (const r of marked) c[r.status]++;
    return c;
  }, [marked]);

  function setStatus(studentId: string, status: Status | null) {
    setEntries((prev) =>
      prev.map((r) =>
        r.studentId === studentId
          ? { ...r, status, note: status === null ? "" : r.note }
          : r
      )
    );
  }

  function setNote(studentId: string, note: string) {
    setEntries((prev) =>
      prev.map((r) => (r.studentId === studentId ? { ...r, note } : r))
    );
  }

  const save = useMutation({
    mutationFn: () =>
      api.post<SaveResponse>("/attendance", {
        date,
        sectionId,
        entries: marked.map((r) => ({
          studentId: r.studentId,
          status: r.status,
          note: r.note,
        })),
      }),
    onSuccess: (res) => {
      toast.success(
        `Attendance saved for ${res.total} student${res.total === 1 ? "" : "s"}.`
      );
      void qc.invalidateQueries({ queryKey: ["attendance-summary"] });
      void qc.invalidateQueries({ queryKey: ["dashboard-summary"] });
    },
    onError: (err) =>
      toast.error(errorMessage(err, "Could not save attendance.")),
  });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-10"
          onClick={onBack}
        >
          <ArrowLeft className="size-4" aria-hidden /> All sections
        </Button>
        <p className="font-medium">{label}</p>
        <p className="text-muted-foreground ml-auto text-sm">
          {marked.length}/{entries.length} marked
        </p>
      </div>

      {roster.isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2" aria-busy="true">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="bg-card h-28 animate-pulse rounded-2xl border"
            />
          ))}
        </div>
      ) : roster.isError || !roster.data ? (
        <DataCard>
          <div
            role="alert"
            className="flex flex-col items-center gap-3 px-6 py-12 text-center"
          >
            <p className="text-sm font-medium">
              This register could not be loaded.
            </p>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void roster.refetch()}
            >
              Try again
            </Button>
          </div>
        </DataCard>
      ) : entries.length === 0 ? (
        <DataCard>
          <EmptyState
            title="No students enrolled in this section"
            description="Enroll students in this section before taking attendance."
          />
        </DataCard>
      ) : (
        <>
          {canMark ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-10"
                onClick={() =>
                  setEntries((prev) =>
                    prev.map((r) => ({ ...r, status: "present" }))
                  )
                }
              >
                <Check className="size-4" aria-hidden /> Mark all present
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-10"
                disabled={marked.length === 0}
                onClick={() =>
                  setEntries((prev) =>
                    prev.map((r) => ({ ...r, status: null, note: "" }))
                  )
                }
              >
                Clear all
              </Button>
            </div>
          ) : (
            <p className="text-muted-foreground text-sm">
              You have read-only access to this register.
            </p>
          )}

          <ul className="flex flex-col gap-3">
            {entries.map((r) => (
              <li
                key={r.studentId}
                className="bg-card flex flex-col gap-3 rounded-2xl border p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="font-medium">
                    {r.lastName}, {r.firstName}
                  </p>
                  <p className="text-muted-foreground font-mono text-xs">
                    {r.admissionNumber}
                    {r.rollNumber ? ` · #${r.rollNumber}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div
                    className="flex flex-wrap gap-1.5"
                    role="group"
                    aria-label={`Attendance status for ${r.lastName}, ${r.firstName}`}
                  >
                    {STATUS_OPTIONS.map((status) => (
                      <button
                        key={status}
                        type="button"
                        disabled={!canMark}
                        aria-pressed={r.status === status}
                        onClick={() =>
                          setStatus(
                            r.studentId,
                            r.status === status ? null : status
                          )
                        }
                        className={cn(
                          "border-border hover:bg-muted focus-visible:ring-ring rounded-full border px-3 py-1.5 text-xs font-medium transition-colors outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-60",
                          r.status === status && STATUS_ACTIVE[status]
                        )}
                      >
                        {STATUS_LABEL[status]}
                      </button>
                    ))}
                  </div>
                  {canMark ? (
                    <Input
                      aria-label={`Note for ${r.lastName}, ${r.firstName}`}
                      placeholder="Note (optional)"
                      value={r.note}
                      maxLength={280}
                      onChange={(e) => setNote(r.studentId, e.target.value)}
                      className="h-9 w-full sm:w-44"
                    />
                  ) : r.note ? (
                    <p className="text-muted-foreground text-sm">{r.note}</p>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>

          {canMark ? (
            <div className="bg-card sticky bottom-4 flex flex-wrap items-center gap-3 rounded-2xl border p-4 shadow-sm">
              <div className="text-muted-foreground flex flex-wrap gap-x-3 gap-y-1 text-xs">
                {STATUS_OPTIONS.map((status) => (
                  <span key={status}>
                    <strong className="text-foreground tabular-nums">
                      {counts[status]}
                    </strong>{" "}
                    {STATUS_LABEL[status].toLowerCase()}
                  </span>
                ))}
              </div>
              <Button
                type="button"
                className="ml-auto"
                disabled={marked.length === 0 || save.isPending}
                onClick={() => save.mutate()}
              >
                {save.isPending
                  ? "Saving…"
                  : `Save register (${marked.length})`}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
