"use client";

import Link from "next/link";
import type { Route } from "next";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { api } from "@/lib/api_client";
import { env } from "@/lib/env";
import { formatCurrency, formatDate } from "@/lib/format";
import { useListParams } from "@/lib/use_list_params";
import { PageHeader } from "@/components/layout/page_header";
import { DataCard, EmptyState } from "@/components/data/data_card";
import { SimpleTable, type Column } from "@/components/data/simple_table";
import { TrendChart } from "@/components/dashboard/charts";
import { StatTile } from "@/components/records/stat_tile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Label } from "@/components/ui/label";

interface Overview {
  range: { from: string; to: string };
  currency: string;
  locale: string;
  canExport: boolean;
  attendance: {
    byClass: {
      classId: string;
      className: string;
      present: number;
      absent: number;
      late: number;
      excused: number;
      total: number;
      rate: number;
    }[];
    chronicAbsentees: {
      studentId: string;
      name: string;
      admissionNumber: string;
      className: string | null;
      daysRecorded: number;
      daysAbsent: number;
      rate: number;
    }[];
    threshold: number;
  } | null;
  fees: {
    totalOverdue: number;
    students: {
      studentId: string;
      name: string;
      admissionNumber: string;
      overdue: number;
      invoices: number;
      oldestDue: string;
      daysOverdue: number;
    }[];
  } | null;
  results: {
    exam: { _id: string; name: string } | null;
    exams: { _id: string; name: string }[];
    passMark?: number;
    classes: {
      classId: string;
      className: string;
      students: number;
      average: number;
      passRate: number;
      top: { name: string; percentage: number } | null;
    }[];
  } | null;
}

const KEYS = ["from", "to", "exam"] as const;

function monthStart(): string {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1))
    .toISOString()
    .slice(0, 10);
}

export default function ReportsPage() {
  const url = useListParams(KEYS);
  const from = url.values.from || monthStart();
  const to = url.values.to || new Date().toISOString().slice(0, 10);
  const q = useQuery({
    queryKey: ["reports", "overview", from, to, url.values.exam],
    queryFn: () =>
      api.get<Overview>("/reports/overview", {
        query: { from, to, examId: url.values.exam || undefined },
      }),
  });
  const d = q.data;
  const money = (n: number) => formatCurrency(n, d?.locale, d?.currency);

  const studentLink = (id: string, name: string) => (
    <Link
      href={`/app/students/${id}` as Route}
      className="font-medium underline-offset-4 hover:underline"
    >
      {name}
    </Link>
  );

  const absenteeCols: Column<
    NonNullable<Overview["attendance"]>["chronicAbsentees"][number] & {
      _id: string;
    }
  >[] = [
    {
      key: "name",
      header: "Student",
      render: (r) => (
        <span>
          {studentLink(r.studentId, r.name)}
          <span className="text-muted-foreground block font-mono text-xs">
            {r.admissionNumber}
          </span>
        </span>
      ),
    },
    { key: "class", header: "Class", render: (r) => r.className ?? "—" },
    {
      key: "absent",
      header: "Days absent",
      render: (r) => `${r.daysAbsent} of ${r.daysRecorded}`,
    },
    {
      key: "rate",
      header: "Attendance",
      render: (r) => (
        <span className="text-destructive font-semibold">{r.rate}%</span>
      ),
    },
  ];

  const defaulterCols: Column<
    NonNullable<Overview["fees"]>["students"][number] & { _id: string }
  >[] = [
    {
      key: "name",
      header: "Student",
      render: (r) => (
        <span>
          {studentLink(r.studentId, r.name)}
          <span className="text-muted-foreground block font-mono text-xs">
            {r.admissionNumber}
          </span>
        </span>
      ),
    },
    {
      key: "overdue",
      header: "Overdue",
      render: (r) => <span className="font-semibold">{money(r.overdue)}</span>,
    },
    { key: "invoices", header: "Invoices", render: (r) => r.invoices },
    {
      key: "since",
      header: "Oldest due",
      render: (r) => `${formatDate(r.oldestDue)} · ${r.daysOverdue}d`,
    },
  ];

  const resultCols: Column<
    NonNullable<Overview["results"]>["classes"][number] & { _id: string }
  >[] = [
    {
      key: "class",
      header: "Class",
      render: (r) => <span className="font-medium">{r.className}</span>,
    },
    { key: "students", header: "Students", render: (r) => r.students },
    { key: "avg", header: "Average", render: (r) => `${r.average}%` },
    { key: "pass", header: "Pass rate", render: (r) => `${r.passRate}%` },
    {
      key: "top",
      header: "Top student",
      render: (r) => (r.top ? `${r.top.name} (${r.top.percentage}%)` : "—"),
      hideOnMobile: true,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports"
        description="Attendance, fees and results across the school."
      >
        {d?.canExport ? (
          <>
            <Button asChild size="sm" variant="outline">
              <a
                href={`${env.API_BASE_URL}/reports/attendance/export.csv?from=${from}&to=${to}`}
              >
                <Download /> Attendance CSV
              </a>
            </Button>
            <Button asChild size="sm" variant="outline">
              <a href={`${env.API_BASE_URL}/reports/fees/export.csv`}>
                <Download /> Fees CSV
              </a>
            </Button>
          </>
        ) : null}
      </PageHeader>

      <div className="bg-card flex flex-wrap items-end gap-3 rounded-2xl border p-4 shadow-sm">
        <div className="space-y-1.5">
          <Label htmlFor="r-from">From</Label>
          <Input
            id="r-from"
            type="date"
            value={from}
            max={to}
            onChange={(e) =>
              e.target.value &&
              url.set({ from: e.target.value, to, exam: url.values.exam })
            }
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="r-to">To</Label>
          <Input
            id="r-to"
            type="date"
            value={to}
            min={from}
            onChange={(e) =>
              e.target.value &&
              url.set({ from, to: e.target.value, exam: url.values.exam })
            }
          />
        </div>
        <p className="text-muted-foreground pb-2 text-xs">
          Attendance uses this range. Fees show everything overdue today.
        </p>
      </div>

      {q.isError ? (
        <DataCard>
          <EmptyState
            title="Reports could not be loaded."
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
        </DataCard>
      ) : null}

      {q.isLoading || d?.attendance ? (
        <section className="space-y-4" aria-labelledby="att-h">
          <h2 id="att-h" className="text-sm font-semibold">
            Attendance
          </h2>
          <DataCard
            title="Attendance by class"
            description="Present + late as a share of recorded days."
          >
            {q.isLoading ? (
              <div className="bg-muted m-5 h-64 animate-pulse rounded-lg" />
            ) : d?.attendance && d.attendance.byClass.length > 0 ? (
              <TrendChart
                variant="bar"
                name="Attendance %"
                data={d.attendance.byClass.map((c) => ({
                  label: c.className,
                  total: c.rate,
                }))}
              />
            ) : (
              <EmptyState title="No attendance recorded in this range" />
            )}
          </DataCard>
          <DataCard
            title="Chronic absentees"
            description={`Students below ${d?.attendance?.threshold ?? 75}% attendance with at least 5 recorded days.`}
          >
            <SimpleTable
              rows={d?.attendance?.chronicAbsentees.map((r) => ({
                ...r,
                _id: r.studentId,
              }))}
              columns={absenteeCols}
              isLoading={q.isLoading}
              empty={
                <EmptyState
                  title="No chronic absentees"
                  description="Everyone is above the threshold in this range."
                />
              }
            />
          </DataCard>
        </section>
      ) : null}
      {q.isLoading || d?.fees ? (
        <section className="space-y-4" aria-labelledby="fees-h">
          <h2 id="fees-h" className="text-sm font-semibold">
            Fees
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <StatTile
              label="Total overdue"
              value={d?.fees ? money(d.fees.totalOverdue) : "—"}
              loading={q.isLoading}
              tone={
                d?.fees && d.fees.totalOverdue > 0 ? "destructive" : undefined
              }
            />
            <StatTile
              label="Students with overdue fees"
              value={d?.fees?.students.length ?? 0}
              loading={q.isLoading}
            />
          </div>
          <DataCard
            title="Fee defaulters"
            description="Unpaid balances past their due date, largest first."
          >
            <SimpleTable
              rows={d?.fees?.students.map((r) => ({ ...r, _id: r.studentId }))}
              columns={defaulterCols}
              isLoading={q.isLoading}
              empty={<EmptyState title="Nothing overdue" />}
            />
          </DataCard>
        </section>
      ) : null}

      {q.isLoading || d?.results ? (
        <section className="space-y-4" aria-labelledby="res-h">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 id="res-h" className="text-sm font-semibold">
              Results
            </h2>
            {d?.results && d.results.exams.length > 0 ? (
              <div className="w-full space-y-1.5 sm:w-64">
                <Label htmlFor="r-exam">Exam</Label>
                <Select
                  id="r-exam"
                  value={d.results.exam?._id ?? ""}
                  onChange={(e) =>
                    url.set({
                      from: url.values.from,
                      to: url.values.to,
                      exam: e.target.value,
                    })
                  }
                >
                  {d.results.exams.map((e) => (
                    <option key={e._id} value={e._id}>
                      {e.name}
                    </option>
                  ))}
                </Select>
              </div>
            ) : null}
          </div>
          <DataCard
            title={
              d?.results?.exam
                ? `Class results · ${d.results.exam.name}`
                : "Class results"
            }
            description={`Average of each student's overall %, and the share at or above ${d?.results?.passMark ?? 40}%.`}
          >
            <SimpleTable
              rows={d?.results?.classes.map((r) => ({ ...r, _id: r.classId }))}
              columns={resultCols}
              isLoading={q.isLoading}
              empty={
                <EmptyState
                  title={
                    d?.results?.exam
                      ? "No marks entered for this exam yet"
                      : "No exams yet"
                  }
                />
              }
            />
          </DataCard>
        </section>
      ) : null}
    </div>
  );
}
