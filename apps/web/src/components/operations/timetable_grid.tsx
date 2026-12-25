"use client";

// A section's (or teacher's) week. Desktop: periods down, days across.
// Phones: one card per day. Empty cells are clickable when editing.

import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";

export interface Slot {
  _id: string;
  sectionId: string;
  section: string | null;
  dayOfWeek: number;
  period: number;
  startTime: string;
  endTime: string;
  subject: { _id: string; name: string; code: string } | null;
  teacher: { _id: string; name: string } | null;
  room: string;
}

export const DAY_NAMES = [
  "",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

export const DEFAULT_TIMES: [string, string][] = [
  ["08:00", "08:45"],
  ["08:50", "09:35"],
  ["09:40", "10:25"],
  ["10:45", "11:30"],
  ["11:35", "12:20"],
  ["13:10", "13:55"],
  ["14:00", "14:45"],
  ["14:50", "15:35"],
];

export function TimetableGrid({
  slots,
  showSection = false,
  onCell,
  minPeriods = 6,
}: {
  slots: Slot[];
  /** Label each period with its section (a teacher's week). */
  showSection?: boolean;
  /** Present when editable. */
  onCell?: (dayOfWeek: number, period: number, slot: Slot | null) => void;
  minPeriods?: number;
}) {
  const days = slots.some((s) => s.dayOfWeek === 6)
    ? [1, 2, 3, 4, 5, 6]
    : [1, 2, 3, 4, 5];
  const periods = Math.max(minPeriods, ...slots.map((s) => s.period), 0);
  const at = new Map(slots.map((s) => [`${s.dayOfWeek}-${s.period}`, s]));
  const timeOf = (p: number) => {
    const s = slots.find((x) => x.period === p);
    return s
      ? `${s.startTime}-${s.endTime}`
      : `${DEFAULT_TIMES[p - 1]?.[0] ?? ""}-${DEFAULT_TIMES[p - 1]?.[1] ?? ""}`;
  };
  const today = ((new Date().getDay() + 6) % 7) + 1;

  const cell = (d: number, p: number) => {
    const s = at.get(`${d}-${p}`) ?? null;
    const body = s ? (
      <>
        <span className="block truncate text-sm font-medium">
          {s.subject?.name ?? "Free period"}
        </span>
        <span className="text-muted-foreground block truncate text-xs">
          {showSection ? (s.section ?? "") : (s.teacher?.name ?? "No teacher")}
          {s.room ? ` · ${s.room}` : ""}
        </span>
      </>
    ) : onCell ? (
      <span className="text-muted-foreground inline-flex items-center gap-1 text-xs">
        <Plus className="size-3.5" aria-hidden /> Add
      </span>
    ) : (
      <span className="text-muted-foreground text-xs">—</span>
    );
    const cls = cn(
      "flex h-full min-h-14 w-full flex-col justify-center rounded-lg px-2.5 py-1.5 text-left",
      s ? "bg-primary/10" : "border border-dashed",
      onCell && "hover:ring-primary/40 cursor-pointer transition hover:ring-2"
    );
    return onCell ? (
      <button
        type="button"
        className={cls}
        onClick={() => onCell(d, p, s)}
        aria-label={`${DAY_NAMES[d]} period ${p}${s ? `: ${s.subject?.name ?? "free"}` : " (empty)"}`}
      >
        {body}
      </button>
    ) : (
      <div className={cls}>{body}</div>
    );
  };

  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full table-fixed border-separate border-spacing-1.5 text-sm">
          <thead>
            <tr>
              <th className="text-muted-foreground w-24 text-left text-xs font-medium">
                Period
              </th>
              {days.map((d) => (
                <th
                  key={d}
                  className={cn(
                    "text-left text-xs font-medium",
                    d === today ? "text-primary" : "text-muted-foreground"
                  )}
                >
                  {DAY_NAMES[d]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: periods }, (_, i) => i + 1).map((p) => (
              <tr key={p}>
                <th
                  scope="row"
                  className="text-left align-middle text-xs font-normal"
                >
                  <span className="block font-medium">P{p}</span>
                  <span className="text-muted-foreground tabular-nums">
                    {timeOf(p)}
                  </span>
                </th>
                {days.map((d) => (
                  <td key={d} className="align-stretch h-16">
                    {cell(d, p)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="space-y-4 md:hidden">
        {days.map((d) => (
          <section key={d} aria-label={DAY_NAMES[d]}>
            <h3
              className={cn(
                "mb-2 text-sm font-semibold",
                d === today && "text-primary"
              )}
            >
              {DAY_NAMES[d]}
            </h3>
            <ol className="space-y-1.5">
              {Array.from({ length: periods }, (_, i) => i + 1).map((p) => (
                <li
                  key={p}
                  className="grid grid-cols-[4.5rem_1fr] items-stretch gap-2"
                >
                  <span className="text-muted-foreground self-center text-xs tabular-nums">
                    P{p}
                    <span className="block">{timeOf(p).split("-")[0]}</span>
                  </span>
                  {cell(d, p)}
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </>
  );
}
