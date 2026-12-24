"use client";

// Dashboard for members who don't see the whole school: students
// parents, teachers, non-teaching staff. Each block appears only when the
// signed-in user is linked to that kind of record; someone who is both a
// teacher and a parent sees both.

import Link from "next/link";
import type { Route } from "next";
import {
  ArrowRight,
  CalendarCheck,
  ClipboardCheck,
  GraduationCap,
  Wallet,
} from "lucide-react";
import { useMeSummary, type StudentSnapshot } from "@/lib/me_data";
import { formatCurrency, formatDate, monthName } from "@/lib/format";
import { useAuth } from "@/providers/auth_provider";
import { DataCard, EmptyState } from "@/components/data/data_card";
import { StatTile } from "@/components/records/stat_tile";
import { StatusPill } from "@/components/records/status_pil";
import { ServicesCard } from "@/components/records/services_card";
import { Button } from "@/components/ui/button";

export function MemberDashboard() {
  const { user } = useAuth();
  const q = useMeSummary();
  const d = q.data;
  const money = (n: number) =>
    formatCurrency(n, d?.school?.locale, d?.school?.currency);
  const nothingLinked =
    d &&
    !d.links.student &&
    !d.links.parent &&
    !d.links.teacher &&
    !d.links.staff;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Welcome{user ? `, ${user.firstName}` : ""}.
        </h1>
        <p className="text-muted-foreground mt-1 text-sm">
          {d?.school ? `Your day at ${d.school.name}.` : "Your day at school."}
        </p>
      </div>

      {q.isLoading ? (
        <div
          className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
          aria-busy="true"
        >
          {[0, 1, 2, 3].map((i) => (
            <StatTile key={i} label="Loading" value="" loading />
          ))}
        </div>
      ) : null}

      {q.isError ? (
        <DataCard>
          <EmptyState
            title="Your dashboard could not be loaded."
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

      {nothingLinked ? (
        <DataCard>
          <EmptyState
            title="Your account isn't linked to a record yet"
            description="Ask the school office to link your sign-in to your student, parent, teacher or staff record. Until then you'll see notifications only."
          />
        </DataCard>
      ) : null}

      {d?.teaching ? (
        <section className="space-y-4" aria-labelledby="teaching-h">
          <h2 id="teaching-h" className="text-sm font-semibold">
            Teaching today
          </h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <StatTile label="My sections" value={d.teaching.sections.length} />
            <StatTile label="Students" value={d.teaching.studentCount} />
            <StatTile
              label="Registers to take"
              value={d.teaching.registersPending}
              tone={d.teaching.registersPending > 0 ? "warning" : "success"}
              hint={
                d.teaching.registersPending > 0
                  ? "Not marked yet today"
                  : "All marked"
              }
            />
          </div>
          <DataCard
            title="My sections"
            description="Take attendance or enter marks."
          >
            {d.teaching.sections.length === 0 ? (
              <EmptyState
                title="No sections assigned"
                description="The school admin assigns you to sections or makes you a class teacher."
              />
            ) : (
              <ul className="divide-y">
                {d.teaching.sections.map((s) => (
                  <li
                    key={s._id}
                    className="flex flex-wrap items-center gap-3 px-5 py-3"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">
                        {s.className ? `${s.className} · ` : ""}Section {s.name}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {s.enrolledCount} students
                      </span>
                    </span>
                    {s.markedToday ? (
                      <StatusPill status="present" label="Marked today" />
                    ) : (
                      <StatusPill status="late" label="Not marked" />
                    )}
                    <Button
                      asChild
                      size="sm"
                      variant={s.markedToday ? "outline" : "default"}
                    >
                      <Link href={`/app/attendance?section=${s._id}` as Route}>
                        <ClipboardCheck /> Register
                      </Link>
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </DataCard>
        </section>
      ) : null}

      {d?.student ? (
        <section className="space-y-4" aria-labelledby="me-h">
          <h2 id="me-h" className="text-sm font-semibold">
            My progress
          </h2>
          <StudentCards snap={d.student} money={money} self />
          {/* My bus route, hostel room and library books - the same card the
              school and parents see (GET /student-records/:id/services allows
              the student's own record). */}
          <div className="grid gap-4 lg:grid-cols-2">
            <ServicesCard studentId={d.student._id} />
          </div>
        </section>
      ) : null}

      {d?.children ? (
        <section className="space-y-4" aria-labelledby="children-h">
          <h2 id="children-h" className="text-sm font-semibold">
            My children
          </h2>
          {d.children.length === 0 ? (
            <DataCard>
              <EmptyState
                title="No children linked yet"
                description="The school links children to your parent record."
              />
            </DataCard>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {d.children.map((c) => (
                <ChildCard key={c._id} snap={c} money={money} />
              ))}
            </div>
          )}
        </section>
      ) : null}

      {d?.employee ? (
        <section className="space-y-4" aria-labelledby="work-h">
          <h2 id="work-h" className="text-sm font-semibold">
            My work
          </h2>
          <div className="grid gap-4 sm:grid-cols-3">
            {d.employee.attendance ? (
              <>
                <StatTile
                  label="Today"
                  value={
                    d.employee.attendance.today ? (
                      <StatusPill status={d.employee.attendance.today} />
                    ) : (
                      <span className="text-muted-foreground text-base">
                        Not marked
                      </span>
                    )
                  }
                />
                <StatTile
                  label="This month"
                  value={`${d.employee.attendance.month.present + d.employee.attendance.month.late} / ${d.employee.attendance.month.total}`}
                  hint="Days present (incl. late)"
                />
              </>
            ) : null}
            {d.employee.latestPayslip ? (
              <StatTile
                label="Latest payslip"
                value={money(d.employee.latestPayslip.netAmount)}
                hint={`${monthName(d.employee.latestPayslip.month)} ${d.employee.latestPayslip.year} · ${d.employee.latestPayslip.status}`}
              />
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href={"/app/my/attendance" as Route}>
                <CalendarCheck /> My attendance
              </Link>
            </Button>
            {d.employee.latestPayslip ? (
              <Button asChild variant="outline" size="sm">
                <Link href={"/app/my/payslips" as Route}>
                  <Wallet /> My payslips
                </Link>
              </Button>
            ) : null}
          </div>
        </section>
      ) : null}
    </div>
  );
}

function StudentCards({
  snap,
  money,
  self,
}: {
  snap: StudentSnapshot;
  money: (n: number) => string;
  self?: boolean;
}) {
  const base = self ? "/app/my" : `/app/children/${snap._id}`;
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatTile
        label="Today"
        value={
          snap.attendance?.today ? (
            <StatusPill status={snap.attendance.today} />
          ) : (
            <span className="text-muted-foreground text-base">Not marked</span>
          )
        }
        hint={
          snap.placement
            ? `${snap.placement.className ?? ""} · ${snap.placement.sectionName ?? ""}`
            : "Not placed in a class"
        }
      />
      <StatTile
        label="Attendance this year"
        value={snap.attendance ? `${snap.attendance.rate}%` : "—"}
        hint={
          snap.attendance
            ? `${snap.attendance.present + snap.attendance.late} of ${snap.attendance.total} days`
            : undefined
        }
        tone={
          snap.attendance && snap.attendance.total > 0
            ? snap.attendance.rate >= 90
              ? "success"
              : snap.attendance.rate >= 75
                ? "warning"
                : "destructive"
            : undefined
        }
      />
      <StatTile
        label="Latest exam"
        value={
          snap.latestExam ? `${snap.latestExam.percentage.toFixed(1)}%` : "—"
        }
        hint={
          snap.latestExam
            ? `${snap.latestExam.name} · Grade ${snap.latestExam.letter}`
            : "No marks yet"
        }
      />
      <StatTile
        label="Fees due"
        value={snap.fees ? money(snap.fees.due) : "—"}
        tone={snap.fees?.nextDue?.overdue ? "destructive" : undefined}
        hint={
          snap.fees?.nextDue
            ? `${snap.fees.nextDue.overdue ? "Overdue since" : "Next due"} ${formatDate(snap.fees.nextDue.dueDate)}`
            : "Nothing due"
        }
      />
      <div className="flex flex-wrap gap-2 sm:col-span-2 xl:col-span-4">
        <Button asChild variant="outline" size="sm">
          <Link
            href={
              (self ? `${base}/attendance` : `${base}?tab=attendance`) as Route
            }
          >
            <CalendarCheck /> Attendance
          </Link>
        </Button>
        <Button asChild variant="outline" size="sm">
          <Link
            href={(self ? `${base}/grades` : `${base}?tab=grades`) as Route}
          >
            <GraduationCap /> Grades
          </Link>
        </Button>
        <Button asChild variant="outline" size="sm">
          <Link href={(self ? `${base}/fees` : `${base}?tab=fees`) as Route}>
            <Wallet /> Fees
          </Link>
        </Button>
      </div>
    </div>
  );
}

function ChildCard({
  snap,
  money,
}: {
  snap: StudentSnapshot;
  money: (n: number) => string;
}) {
  return (
    <DataCard>
      <Link
        href={`/app/children/${snap._id}` as Route}
        className="hover:bg-muted/50 flex items-center gap-3 border-b px-5 py-4 transition-colors"
      >
        <span className="bg-primary/10 text-primary grid size-10 place-items-center rounded-full text-sm font-semibold">
          {snap.name
            .split(" ")
            .map((p) => p[0])
            .slice(0, 2)
            .join("")}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{snap.name}</span>
          <span className="text-muted-foreground text-xs">
            {snap.placement
              ? `${snap.placement.className ?? ""} · Section ${snap.placement.sectionName ?? ""}`
              : "Not placed in a class"}
          </span>
        </span>
        <ArrowRight className="text-muted-foreground size-4" aria-hidden />
      </Link>
      <dl className="grid grid-cols-3 divide-x text-center">
        <div className="px-2 py-3">
          <dt className="text-muted-foreground text-[11px] uppercase">Today</dt>
          <dd className="mt-1">
            {snap.attendance?.today ? (
              <StatusPill status={snap.attendance.today} />
            ) : (
              <span className="text-muted-foreground text-sm">—</span>
            )}
          </dd>
        </div>
        <div className="px-2 py-3">
          <dt className="text-muted-foreground text-[11px] uppercase">
            Attendance
          </dt>
          <dd className="mt-1 text-sm font-semibold tabular-nums">
            {snap.attendance ? `${snap.attendance.rate}%` : "—"}
          </dd>
        </div>
        <div className="px-2 py-3">
          <dt className="text-muted-foreground text-[11px] uppercase">
            Fees due
          </dt>
          <dd
            className={`mt-1 text-sm font-semibold tabular-nums ${snap.fees?.nextDue?.overdue ? "text-destructive" : ""}`}
          >
            {snap.fees ? money(snap.fees.due) : "—"}
          </dd>
        </div>
      </dl>
    </DataCard>
  );
}
