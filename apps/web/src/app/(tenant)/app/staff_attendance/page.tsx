"use client";

import { useState } from "react";
import { useSyncedState } from "@/hooks/use_synced_state";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api_client";
import { PageHeader } from "@/components/layout/page_header";
import { DataCard, EmptyState } from "@/components/data/data_card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

type Status = "present" | "absent" | "late" | "excused";

interface StaffEntry {
  teacherId?: string;
  staffId?: string;
  employeeId: string;
  firstName: string;
  lastName: string;
  department?: string;
  status: Status | null;
  note: string;
}

interface StaffAttendanceResponse {
  date: string;
  teachers: (StaffEntry & { teacherId: string })[];
  staff: (StaffEntry & { staffId: string })[];
}

const STATUS: Status[] = ["present", "absent", "late", "excused"];

// Tinted fill + coloured border keeps text at full contrast in both themes.
const STYLE: Record<Status, string> = {
  present: "border-success bg-success/15",
  absent: "border-destructive bg-destructive/15",
  late: "border-warning bg-warning/20",
  excused: "border-info bg-info/15",
};

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function StaffAttendancePage() {
  const qc = useQueryClient();
  const [date, setDate] = useState<string>(today());

  const q = useQuery({
    queryKey: ["staff-attendance", date],
    queryFn: () =>
      api.get<StaffAttendanceResponse>("/staff-attendance", {
        query: { date },
      }),
    enabled: Boolean(date),
  });

  // Start from what is already recorded for the day; changing day resets edits.
  const [tStatus, setTStatus] = useSyncedState(q.data, (data) => {
    const out: Record<string, Status> = {};
    for (const x of data?.teachers ?? [])
      if (x.status) out[x.teacherId] = x.status;
    return out;
  });
  const [sStatus, setSStatus] = useSyncedState(q.data, (data) => {
    const out: Record<string, Status> = {};
    for (const x of data?.staff ?? []) if (x.status) out[x.staffId] = x.status;
    return out;
  });

  const markAll = (status: Status) => {
    if (!q.data) return;
    setTStatus(
      Object.fromEntries(q.data.teachers.map((t) => [t.teacherId, status]))
    );
    setSStatus(
      Object.fromEntries(q.data.staff.map((x) => [x.staffId, status]))
    );
  };
  const total = (q.data?.teachers.length ?? 0) + (q.data?.staff.length ?? 0);
  const unmarked =
    (q.data?.teachers.filter((t) => !tStatus[t.teacherId]).length ?? 0) +
    (q.data?.staff.filter((x) => !sStatus[x.staffId]).length ?? 0);

  const save = useMutation({
    mutationFn: () => {
      if (!q.data) throw new Error("no roster");
      const entries = [
        ...q.data.teachers
          .filter((t) => tStatus[t.teacherId])
          .map((t) => ({
            teacherId: t.teacherId,
            status: tStatus[t.teacherId]!,
            note: t.note ?? "",
          })),
        ...q.data.staff
          .filter((s) => sStatus[s.staffId])
          .map((s) => ({
            staffId: s.staffId,
            status: sStatus[s.staffId]!,
            note: s.note ?? "",
          })),
      ];
      return api.post("/staff-attendance", { date, entries });
    },
    onSuccess: () => {
      toast.success("Staff attendance saved.");
      void qc.invalidateQueries({ queryKey: ["staff-attendance", date] });
    },
    onError: (err: unknown) =>
      toast.error(err instanceof ApiError ? err.message : "Could not save."),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staff attendance"
        description="Mark teachers and non-teaching staff present, absent, late, or excused."
      />

      <DataCard title="Day">
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-end">
          <Field label="Date" htmlFor="date" className="sm:w-56">
            <Input
              id="date"
              type="date"
              value={date}
              max={today()}
              onChange={(e) => e.target.value && setDate(e.target.value)}
            />
          </Field>
          {total > 0 ? (
            <Button
              type="button"
              variant="outline"
              className="sm:mb-0"
              onClick={() => markAll("present")}
            >
              Mark everyone present
            </Button>
          ) : null}
        </div>
      </DataCard>

      {q.isLoading ? (
        <DataCard>
          <div className="text-muted-foreground p-5 text-sm">Loading…</div>
        </DataCard>
      ) : (
        <>
          <DataCard title={`Teachers - ${q.data?.teachers.length ?? 0}`}>
            {q.data && q.data.teachers.length > 0 ? (
              <ul className="divide-border divide-y">
                {q.data.teachers.map((t) => (
                  <Row
                    key={t.teacherId}
                    label={`${t.firstName} ${t.lastName}`}
                    sub={t.employeeId}
                    current={tStatus[t.teacherId]}
                    onPick={(s) =>
                      setTStatus((p) => ({ ...p, [t.teacherId]: s }))
                    }
                  />
                ))}
              </ul>
            ) : (
              <EmptyState title="No teachers." />
            )}
          </DataCard>

          <DataCard title={`Other staff - ${q.data?.staff.length ?? 0}`}>
            {q.data && q.data.staff.length > 0 ? (
              <ul className="divide-border divide-y">
                {q.data.staff.map((s) => (
                  <Row
                    key={s.staffId}
                    label={`${s.firstName} ${s.lastName}`}
                    sub={`${s.employeeId}${s.department ? ` · ${s.department}` : ""}`}
                    current={sStatus[s.staffId]}
                    onPick={(st) =>
                      setSStatus((p) => ({ ...p, [s.staffId]: st }))
                    }
                  />
                ))}
              </ul>
            ) : (
              <EmptyState title="No non-teaching staff." />
            )}
          </DataCard>

          <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:justify-end">
            {unmarked > 0 && total > 0 ? (
              <p className="text-muted-foreground text-xs sm:mr-auto">
                {unmarked} not marked - they won&apos;t be saved.
              </p>
            ) : null}
            <Button
              onClick={() => save.mutate()}
              disabled={save.isPending || unmarked === total}
            >
              {save.isPending ? "Saving…" : "Save staff attendance"}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

function Row({
  label,
  sub,
  current,
  onPick,
}: {
  label: string;
  sub: string;
  current: Status | undefined;
  onPick: (s: Status) => void;
}) {
  return (
    <li className="flex flex-col gap-3 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="text-sm font-medium">{label}</p>
        <p className="text-muted-foreground font-mono text-xs">{sub}</p>
      </div>
      <div
        role="radiogroup"
        aria-label={`Attendance for ${label}`}
        className="flex flex-wrap items-center gap-1.5"
      >
        {STATUS.map((s) => {
          const active = current === s;
          return (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onPick(s)}
              className={`focus-visible:ring-ring h-10 rounded-lg border px-3 text-xs font-medium capitalize transition-colors outline-none focus-visible:ring-2 ${
                active
                  ? STYLE[s]
                  : "border-border text-muted-foreground hover:bg-muted"
              }`}
            >
              {s}
            </button>
          );
        })}
      </div>
    </li>
  );
}
