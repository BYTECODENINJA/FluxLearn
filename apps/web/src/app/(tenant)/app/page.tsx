"use client";

import Link from "next/link";
import type { ReactElement } from "react";
import type { Route } from "next";
import { useQuery } from "@tanstack/react-query";
import {
  CheckCircle2,
  Circle,
  ClipboardCheck,
  GraduationCap,
  Users,
  UserCog,
} from "lucide-react";
import type { Permission } from "@fluxlearn/types/Permission";
import { api } from "@/lib/api_client";
import { useSampleMode } from "@/providers/sample_mode";
import { useAuth } from "@/providers/auth_provider";
import { Can } from "@/components/permissions/can";
import { DataCard } from "@/components/data/data_card";
import {
  SplitChart,
  TrendChart,
  fillRecentDays,
} from "@/components/dashboard/charts";
import { MemberDashboard } from "@/components/dashboard/member_dashboard";

const SHORTCUTS: {
  label: string;
  href: Route;
  icon: typeof Users;
  anyOf: readonly Permission[];
}[] = [
  {
    label: "Take attendance",
    href: "/app/attendance",
    icon: ClipboardCheck,
    anyOf: ["attendance:mark"],
  },
  {
    label: "Classes & sections",
    href: "/app/classes",
    icon: GraduationCap,
    anyOf: ["class:create", "class:read"],
  },
  {
    label: "Add a teacher",
    href: "/app/teachers",
    icon: UserCog,
    anyOf: ["teacher:create"],
  },
  {
    label: "Add a student",
    href: "/app/students",
    icon: Users,
    anyOf: ["student:create"],
  },
];

// Blocks the caller can't read come back null.
interface Summary {
  counts: {
    students: number;
    teachers: number;
    staff: number;
    parents: number;
    classes: number;
    sections: number;
  } | null;
  finance: {
    outstanding: number | null;
    collectedThisMonth: number | null;
    payrollPendingThisMonth: number | null;
    payrollPendingCount: number | null;
  } | null;
  attendance: {
    today: { present: number; absent: number; late: number; excused: number };
    sectionsMarkedToday?: number;
  } | null;
  setup?: {
    academicYears: number;
    currentAcademicYear: string | null;
    subjects: number;
    enrolledStudents: number;
  };
  feesTrend: { _id: string; total: number }[];
}

const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

export default function AppHome() {
  const { user } = useAuth();
  // School-wide staff get the school dashboard; everyone else gets their own.
  if (user && !user.permissions.includes("school:read:tenant"))
    return <MemberDashboard />;
  return <SchoolDashboard />;
}

function SchoolDashboard() {
  const { user } = useAuth();
  const sample = useSampleMode();
  const summary = useQuery({
    queryKey: ["dashboard-summary", sample.on ? "demo" : "live"],
    queryFn: () => api.get<Summary>("/dashboard/summary"),
  });
  const data = summary.data;
  const loading = sample.busy || summary.isLoading;
  const fees = fillRecentDays(
    (data?.feesTrend ?? []).map((row) => ({ day: row._id, total: row.total })),
    14
  );
  const today = data?.attendance?.today;
  const fin = data?.finance;
  const showFees = !data || fin?.collectedThisMonth != null;
  const showAttendance = !data || data.attendance !== null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Welcome{user ? `, ${user.firstName}` : ""}.
        </h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Fees, attendance, and people for this school.
        </p>
      </div>

      <Can permission="class:create">
        {data && !loading ? <SetupChecklist data={data} /> : null}
      </Can>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="Students"
          value={data?.counts?.students}
          loading={loading}
        />
        <Stat
          label="Teachers"
          value={data?.counts?.teachers}
          loading={loading}
        />
        {showFees ? (
          <>
            <Stat
              label="Collected this month"
              value={
                fin?.collectedThisMonth != null
                  ? money.format(fin.collectedThisMonth)
                  : undefined
              }
              loading={loading}
            />
            <Stat
              label="Fees outstanding"
              value={
                fin?.outstanding != null
                  ? money.format(fin.outstanding)
                  : undefined
              }
              loading={loading}
            />
          </>
        ) : (
          <>
            <Stat
              label="Classes"
              value={data?.counts?.classes}
              loading={loading}
            />
            <Stat
              label="Present today"
              value={today?.present}
              loading={loading}
            />
          </>
        )}
      </section>

      {summary.isError ? (
        <DataCard>
          <p className="text-muted-foreground p-5 text-sm" role="alert">
            The summary could not be loaded.{" "}
            <button
              type="button"
              className="text-primary underline"
              onClick={() => void summary.refetch()}
            >
              Try again
            </button>
          </p>
        </DataCard>
      ) : null}

      {showFees || showAttendance ? (
        <div className="grid gap-4 lg:grid-cols-3">
          {showFees ? (
            <DataCard
              title="Fees collected"
              description="Last 14 days."
              className={showAttendance ? "lg:col-span-2" : "lg:col-span-3"}
            >
              <TrendChart data={fees} name="Collected" />
            </DataCard>
          ) : null}
          {showAttendance ? (
            <DataCard
              title="Attendance today"
              description="Marks recorded for today."
              className={showFees ? undefined : "lg:col-span-3"}
            >
              <SplitChart
                slices={[
                  { name: "Present", value: today?.present ?? 0 },
                  { name: "Absent", value: today?.absent ?? 0 },
                  { name: "Late", value: today?.late ?? 0 },
                  { name: "Excused", value: today?.excused ?? 0 },
                ]}
              />
            </DataCard>
          ) : null}
        </div>
      ) : null}

      <DataCard title="People" description="Headcount in this school.">
        <ul className="grid gap-4 p-5 sm:grid-cols-2 xl:grid-cols-4">
          <Meter
            label="Students"
            value={data?.counts?.students ?? 0}
            max={peopleMax(data)}
          />
          <Meter
            label="Teachers"
            value={data?.counts?.teachers ?? 0}
            max={peopleMax(data)}
          />
          <Meter
            label="Parents"
            value={data?.counts?.parents ?? 0}
            max={peopleMax(data)}
          />
          <Meter
            label="Staff"
            value={data?.counts?.staff ?? 0}
            max={peopleMax(data)}
          />
        </ul>
      </DataCard>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {SHORTCUTS.map((item) => (
          <Can key={item.href} anyOf={item.anyOf}>
            <Link
              href={item.href}
              className="bg-card hover:border-primary/40 flex items-center gap-4 rounded-2xl border p-4 shadow-sm transition-colors"
            >
              <span className="bg-primary/10 text-primary grid size-11 place-items-center rounded-xl">
                <item.icon className="size-5" />
              </span>
              <span className="text-sm font-medium">{item.label}</span>
            </Link>
          </Can>
        ))}
      </section>
    </div>
  );
}

// First-run guide for a newly approved school. Each step reads live counts,
// and the card disappears once every step is done.
function SetupChecklist({ data }: { data: Summary }): ReactElement | null {
  const steps: { label: string; detail: string; href: Route; done: boolean }[] =
    [
      {
        label: "Create the academic year",
        detail: data.setup?.currentAcademicYear
          ? `Current: ${data.setup.currentAcademicYear}`
          : "Add one and mark it as current.",
        href: "/app/academic-years",
        done: (data.setup?.academicYears ?? 0) > 0,
      },
      {
        label: "Add subjects",
        detail: "Mathematics, English, Science…",
        href: "/app/subjects",
        done: (data.setup?.subjects ?? 0) > 0,
      },
      {
        label: "Create classes",
        detail: "Grade 1, Grade 2… in the current year.",
        href: "/app/classes",
        done: (data.counts?.classes ?? 0) > 0,
      },
      {
        label: "Add sections to each class",
        detail: "Open a class and add sections A, B…",
        href: "/app/classes",
        done: (data.counts?.sections ?? 0) > 0,
      },
      {
        label: "Add teachers",
        detail: "Each gets a sign-in. Assign them to classes and sections.",
        href: "/app/teachers",
        done: (data.counts?.teachers ?? 0) > 0,
      },
      {
        label: "Add students",
        detail: "Admission details for each student.",
        href: "/app/students",
        done: (data.counts?.students ?? 0) > 0,
      },
      {
        label: "Enroll students in sections",
        detail: "Place every student in a class and section.",
        href: "/app/classes",
        done: (data.setup?.enrolledStudents ?? 0) > 0,
      },
      {
        label: "Take today's attendance",
        detail: "Mark the register for each section.",
        href: "/app/attendance",
        done: (data.attendance?.sectionsMarkedToday ?? 0) > 0,
      },
    ];
  const done = steps.filter((s) => s.done).length;
  if (done === steps.length) return null;
  const next = steps.find((s) => !s.done);

  return (
    <DataCard
      title="Get your school running"
      description={`${done} of ${steps.length} steps done. Work top to bottom - each step builds on the one before.`}
    >
      <div className="px-5 pt-4">
        <div
          className="bg-muted h-2 overflow-hidden rounded-full"
          role="progressbar"
          aria-valuenow={done}
          aria-valuemin={0}
          aria-valuemax={steps.length}
          aria-label="Setup progress"
        >
          <div
            className="bg-primary h-full rounded-full transition-[width] duration-300"
            style={{ width: `${(done / steps.length) * 100}%` }}
          />
        </div>
      </div>
      <ol className="grid gap-1 p-3 sm:grid-cols-2">
        {steps.map((step, index) => {
          const isNext = step === next;
          return (
            <li key={step.label}>
              <Link
                href={step.href}
                className={`flex items-start gap-3 rounded-xl p-3 transition-colors ${
                  isNext
                    ? "bg-primary/10 hover:bg-primary/15"
                    : "hover:bg-muted"
                }`}
                aria-current={isNext ? "step" : undefined}
              >
                {step.done ? (
                  <CheckCircle2
                    className="text-success mt-0.5 size-5 shrink-0"
                    aria-hidden
                  />
                ) : (
                  <Circle
                    className="text-muted-foreground mt-0.5 size-5 shrink-0"
                    aria-hidden
                  />
                )}
                <span className="min-w-0">
                  <span
                    className={`block text-sm font-medium ${step.done ? "text-muted-foreground line-through" : ""}`}
                  >
                    {index + 1}. {step.label}
                    <span className="sr-only">
                      {step.done ? " (done)" : " (to do)"}
                    </span>
                  </span>
                  <span className="text-muted-foreground block text-xs">
                    {step.detail}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </DataCard>
  );
}

function peopleMax(data: Summary | undefined): number {
  if (!data?.counts) return 1;
  return Math.max(
    1,
    data.counts.students,
    data.counts.teachers,
    data.counts.parents,
    data.counts.staff
  );
}

function Stat({
  label,
  value,
  loading,
}: {
  label: string;
  value: string | number | undefined;
  loading: boolean;
}) {
  return (
    <div className="bg-card rounded-2xl border p-4 shadow-sm">
      <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
        {label}
      </p>
      <p className="mt-2 text-3xl font-semibold tabular-nums">
        {loading ? (
          <span className="bg-muted inline-block h-8 w-16 animate-pulse rounded" />
        ) : (
          (value ?? 0)
        )}
      </p>
    </div>
  );
}

function Meter({
  label,
  value,
  max,
}: {
  label: string;
  value: number;
  max: number;
}) {
  const width = `${Math.round((value / max) * 100)}%`;
  return (
    <li>
      <div className="mb-1 flex items-baseline justify-between text-sm">
        <span>{label}</span>
        <span className="font-medium tabular-nums">{value}</span>
      </div>
      <div className="bg-muted h-2 overflow-hidden rounded-full">
        <div className="bg-primary h-full rounded-full" style={{ width }} />
      </div>
    </li>
  );
}
