"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import type { Route } from "next";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  BadgeCheck,
  BarChart3,
  Banknote,
  Bell,
  Building2,
  CalendarCheck,
  CheckCircle2,
  ClipboardList,
  Clock,
  GraduationCap,
  Mail,
  Pause,
  ShieldCheck,
  Sparkles,
  UserRound,
  Users,
  Wallet,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/providers/auth_provider";
import { api } from "@/lib/api_client";
import {
  DashboardShell,
  WELCOME_GROUPS,
} from "@/components/layout/dashboard_shell";
import { DataCard } from "@/components/data/data_card";
import { SplitChart } from "@/components/dashboard/charts";
import { Button } from "@/components/ui/button";
import { VerifyEmailBanner } from "@/components/auth/verify_email_banner";

interface MySchool {
  id: string;
  name: string;
  type: string;
  status: "pending_approval" | "active" | "suspended" | "rejected";
  createdAt: string;
  approvedAt: string | null;
  rejectedAt: string | null;
  rejectedReason: string | null;
  suspendedAt: string | null;
  suspendedReason: string | null;
}

// Landing dashboard for self-registered 'user' accounts. These users
// have no tenant context, so the regular /app shell isn't a fit. They wait here
// until a school admin invites them onto a tenant, or until they apply to bring
// their own institution. Non-'user' roles bounce.
export function WelcomeView() {
  const router = useRouter();
  const { user, loading } = useAuth();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/login" as Route);
      return;
    }
    if (user.role === "super_admin") router.replace("/platform" as Route);
    else if (user.role !== "user") router.replace("/app" as Route);
  }, [loading, user, router]);

  const mySchoolQuery = useQuery({
    queryKey: ["my-school"],
    queryFn: () => api.get<MySchool | null>("/schools/mine"),
    enabled: Boolean(user && user.role === "user"),
  });

  if (loading || !user || user.role !== "user") {
    return (
      <div className="grid min-h-dvh place-items-center">
        <p className="text-muted-foreground text-sm">Loading...</p>
      </div>
    );
  }

  const emailVerified = Boolean(user.emailVerifiedAt);
  const mySchool = mySchoolQuery.data ?? null;

  return (
    <DashboardShell groups={WELCOME_GROUPS} eyebrow="Account">
      <div className="w-full">
        {!emailVerified ? (
          <div className="mb-6">
            <VerifyEmailBanner />
          </div>
        ) : null}

        <section className="space-y-2">
          <div className="text-muted-foreground inline-flex items-center gap-2 text-xs">
            <Sparkles className="text-primary size-3.5" aria-hidden />
            <span>Your fluxlearn dashboard</span>
          </div>
          <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
            Welcome, {user.firstName}.
          </h1>
          <p className="text-muted-foreground max-w-2xl text-sm sm:text-base">
            Your personal account is ready. From here you can bring your school
            onto fluxlearn, or wait for an administrator to add you to an
            existing institution.
          </p>
        </section>

        <section className="mt-8 grid gap-5 lg:grid-cols-3">
          <div className="space-y-5">
            <DataCard
              title="Setup"
              description="What is finished on this account."
            >
              <SplitChart
                slices={[
                  {
                    name: "Done",
                    value:
                      (emailVerified ? 1 : 0) +
                      (mySchool ? 1 : 0) +
                      (mySchool?.status === "active" ? 1 : 0),
                  },
                  {
                    name: "Still open",
                    value:
                      3 -
                      ((emailVerified ? 1 : 0) +
                        (mySchool ? 1 : 0) +
                        (mySchool?.status === "active" ? 1 : 0)),
                  },
                ]}
              />
            </DataCard>
            <AccountCard
              firstName={user.firstName}
              lastName={user.lastName}
              email={user.email}
              emailVerified={emailVerified}
              schoolName={mySchool?.name ?? null}
              schoolStatus={mySchool?.status ?? null}
            />
          </div>
          {mySchool ? (
            <SchoolApplicationCard
              school={mySchool}
              className="lg:col-span-2"
            />
          ) : (
            <SchoolRegistrationCard className="lg:col-span-2" />
          )}
        </section>

        <section className="mt-10 space-y-4">
          <header className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-xl font-semibold tracking-tight">
                What you&apos;ll unlock
              </h2>
              <p className="text-muted-foreground text-sm">
                Every facility your school needs, in one connected platform.
              </p>
            </div>
            <Link
              href={"/features" as Route}
              className="text-foreground inline-flex items-center gap-1 text-sm font-medium underline-offset-4 hover:underline"
            >
              See all features <ArrowRight className="size-4" aria-hidden />
            </Link>
          </header>
          <FacilitiesGrid />
        </section>

        <section className="mt-10">
          <InvitedCard email={user.email} />
        </section>
      </div>
    </DashboardShell>
  );
}

const SCHOOL_STATUS_LABEL: Record<MySchool["status"], string> = {
  pending_approval: "Pending review",
  active: "Active",
  suspended: "Suspended",
  rejected: "Rejected",
};

const SCHOOL_STATUS_TONE: Record<MySchool["status"], string> = {
  pending_approval:
    "border-[color-mix(in_oklch,var(--warning)_30%,transparent)] bg-[color-mix(in_oklch,var(--warning)_15%,transparent)] text-foreground",
  active:
    "border-[color-mix(in_oklch,var(--success)_30%,transparent)] bg-[color-mix(in_oklch,var(--success)_15%,transparent)] text-success",
  suspended:
    "border-[color-mix(in_oklch,var(--destructive)_30%,transparent)] bg-[color-mix(in_oklch,var(--destructive)_15%,transparent)] text-danger",
  rejected: "border-border bg-muted text-muted-foreground",
};

function AccountCard({
  firstName,
  lastName,
  email,
  emailVerified,
  schoolName,
  schoolStatus,
}: {
  firstName: string;
  lastName: string;
  email: string;
  emailVerified: boolean;
  schoolName: string | null;
  schoolStatus: MySchool["status"] | null;
}) {
  return (
    <div className="border-border/60 bg-card/80 supports-backdrop-filter:bg-card/70 rounded-2xl border p-5 shadow-sm backdrop-blur-sm">
      <div className="flex items-center gap-2 text-xs font-medium">
        <UserRound className="text-primary size-4" aria-hidden />
        <span className="text-muted-foreground tracking-wide uppercase">
          Your account
        </span>
      </div>

      <div className="mt-4 flex items-center gap-3">
        <span
          aria-hidden
          className="bg-primary/10 text-primary grid size-12 place-items-center rounded-full text-base font-semibold"
        >
          {firstName.charAt(0)}
          {lastName.charAt(0)}
        </span>
        <div className="min-w-0">
          <p className="truncate text-base font-medium">
            {firstName} {lastName}
          </p>
          <p className="text-muted-foreground truncate text-sm">{email}</p>
        </div>
      </div>

      <dl className="mt-5 space-y-3 text-sm">
        <div className="flex items-center justify-between gap-3">
          <dt className="text-muted-foreground inline-flex items-center gap-2">
            <Mail className="size-4" aria-hidden /> Email
          </dt>
          <dd>
            {emailVerified ? (
              <span className="text-primary inline-flex items-center gap-1 rounded-full bg-[color-mix(in_oklch,var(--primary)_15%,transparent)] px-2 py-0.5 text-xs font-medium">
                <BadgeCheck className="size-3.5" aria-hidden /> Verified
              </span>
            ) : (
              <span className="border-border bg-muted text-muted-foreground inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium">
                Pending verification
              </span>
            )}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-muted-foreground inline-flex items-center gap-2">
            <ShieldCheck className="size-4" aria-hidden /> Role
          </dt>
          <dd className="text-foreground text-xs font-medium">
            Personal account
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-muted-foreground inline-flex items-center gap-2">
            <Building2 className="size-4" aria-hidden /> School
          </dt>
          <dd className="text-right text-xs">
            {schoolName ? (
              <>
                <p className="text-foreground truncate font-medium">
                  {schoolName}
                </p>
                {schoolStatus ? (
                  <p className="text-muted-foreground">
                    {SCHOOL_STATUS_LABEL[schoolStatus]}
                  </p>
                ) : null}
              </>
            ) : (
              <span className="text-muted-foreground">Not yet linked</span>
            )}
          </dd>
        </div>
      </dl>
    </div>
  );
}

function SchoolApplicationCard({
  school,
  className,
}: {
  school: MySchool;
  className?: string;
}) {
  const status = school.status;
  const tone = SCHOOL_STATUS_TONE[status];
  const Icon =
    status === "active"
      ? CheckCircle2
      : status === "pending_approval"
        ? Clock
        : status === "suspended"
          ? Pause
          : XCircle;

  const title =
    status === "active"
      ? "Your school is live"
      : status === "pending_approval"
        ? "Application under review"
        : status === "suspended"
          ? "Your school is suspended"
          : "Application not approved";

  const body =
    status === "active"
      ? "Your school is approved and ready. Head to the app to start setting up academic years, classes, and people."
      : status === "pending_approval"
        ? "A fluxlearn admin is reviewing your application. We'll email you the moment it's approved — typically within one business day."
        : status === "suspended"
          ? (school.suspendedReason ??
            "Your school has been temporarily suspended. Contact support to learn more.")
          : (school.rejectedReason ??
            "Your application wasn't approved this time. Reply to the email we sent for next steps.");

  return (
    <div
      className={`border-border/60 bg-card/80 supports-backdrop-filter:bg-card/70 rounded-2xl border p-5 shadow-sm backdrop-blur-sm sm:p-6 ${className ?? ""}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-muted-foreground inline-flex items-center gap-2 text-xs font-medium tracking-wide uppercase">
            <Building2 className="text-primary size-4" aria-hidden />
            <span>Your school</span>
          </div>
          <h2 className="mt-2 truncate text-lg font-semibold tracking-tight sm:text-xl">
            {school.name}
          </h2>
          <p className="text-muted-foreground mt-0.5 text-xs capitalize">
            {school.type}
          </p>
        </div>
        <span
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${tone}`}
        >
          <Icon aria-hidden className="size-3.5" />
          {SCHOOL_STATUS_LABEL[status]}
        </span>
      </div>

      <div className="border-border/60 mt-5 rounded-lg border p-4">
        <p className="text-foreground text-sm font-medium">{title}</p>
        <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
          {body}
        </p>
      </div>

      <div className="text-muted-foreground mt-4 grid gap-1 text-xs sm:grid-cols-2">
        <p>
          Applied on{" "}
          <span className="text-foreground">
            {new Date(school.createdAt).toLocaleDateString()}
          </span>
        </p>
        {school.approvedAt ? (
          <p>
            Approved on{" "}
            <span className="text-foreground">
              {new Date(school.approvedAt).toLocaleDateString()}
            </span>
          </p>
        ) : null}
      </div>

      {status === "active" ? (
        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <Button asChild className="h-11 flex-1 sm:flex-none">
            <Link href={"/app" as Route}>
              Open app
              <ArrowRight className="ml-1.5 size-4" aria-hidden />
            </Link>
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function SchoolRegistrationCard({ className }: { className?: string }) {
  const steps = [
    {
      n: 1,
      title: "Submit your application",
      body: "Tell us about your institution, your expected student count, and who the primary admin will be.",
    },
    {
      n: 2,
      title: "Review by fluxlearn",
      body: "A fluxlearn admin reviews your application — typically within one business day. You'll get an email when it's decided.",
    },
    {
      n: 3,
      title: "Go live",
      body: "Once approved, your school workspace is provisioned with default roles and you can start onboarding staff, students, and parents.",
    },
  ];

  return (
    <div
      className={`border-border/60 bg-card/80 supports-backdrop-filter:bg-card/70 rounded-2xl border p-5 shadow-sm backdrop-blur-sm sm:p-6 ${className ?? ""}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-muted-foreground inline-flex items-center gap-2 text-xs font-medium tracking-wide uppercase">
            <Building2 className="text-primary size-4" aria-hidden />
            <span>School registration</span>
          </div>
          <h2 className="mt-2 text-lg font-semibold tracking-tight sm:text-xl">
            Bring your institution onto fluxlearn
          </h2>
          <p className="text-muted-foreground mt-1 max-w-xl text-sm">
            Apply to register your school, college, institute, or coaching
            center. You&apos;ll be the founding admin and can invite your team
            after approval.
          </p>
        </div>
      </div>

      <ol className="mt-5 grid gap-3 sm:grid-cols-3">
        {steps.map((s) => (
          <li
            key={s.n}
            className="border-border/60 bg-background/60 rounded-lg border p-4 text-sm"
          >
            <div className="bg-primary/10 text-primary mb-2 grid size-7 place-items-center rounded-md text-xs font-semibold">
              {s.n}
            </div>
            <p className="text-foreground font-medium">{s.title}</p>
            <p className="text-muted-foreground mt-1 text-xs leading-relaxed">
              {s.body}
            </p>
          </li>
        ))}
      </ol>

      <div className="mt-5 flex flex-col gap-2 sm:flex-row">
        <Button asChild className="h-11 flex-1 sm:flex-none">
          <Link href={"/onboarding/school" as Route}>
            Apply to register a school
            <ArrowRight className="ml-1.5 size-4" aria-hidden />
          </Link>
        </Button>
        <Button asChild variant="outline" className="h-11 flex-1 sm:flex-none">
          <Link href={"/pricing" as Route}>See pricing</Link>
        </Button>
        <Button asChild variant="ghost" className="h-11 flex-1 sm:flex-none">
          <Link href={"/contact" as Route}>Talk to us</Link>
        </Button>
      </div>
    </div>
  );
}

const FACILITIES = [
  {
    icon: GraduationCap,
    title: "Admissions & enrollment",
    body: "Academic years, classes, sections, and the full enrollment lifecycle.",
  },
  {
    icon: CalendarCheck,
    title: "Attendance",
    body: "Daily marking for students and staff with roll-ups by class and section.",
  },
  {
    icon: ClipboardList,
    title: "Gradebook & remarks",
    body: "Exams, marks with percentage + letter grades, and teacher remarks.",
  },
  {
    icon: Wallet,
    title: "Fees & invoicing",
    body: "Flexible fee plans, invoices, payments, and beautiful PDF receipts.",
  },
  {
    icon: Banknote,
    title: "Payroll",
    body: "Run monthly payroll with earnings, deductions, and payslip PDFs.",
  },
  {
    icon: BarChart3,
    title: "Reports & dashboards",
    body: "Role-based dashboards with CSV and PDF exports across every module.",
  },
  {
    icon: Bell,
    title: "Notifications",
    body: "Transactional emails via Resend, with audit-logged delivery records.",
  },
  {
    icon: Users,
    title: "Roles & permissions",
    body: "Granular permission keys bundled into roles, with per-tenant overrides.",
  },
  {
    icon: ShieldCheck,
    title: "Multi-tenant security",
    body: "Strict schoolId isolation, encrypted PII, and argon2id password hashing.",
  },
] as const;

function FacilitiesGrid() {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {FACILITIES.map((f) => (
        <li
          key={f.title}
          className="border-border/60 bg-card/70 supports-backdrop-filter:bg-card/60 rounded-xl border p-4 backdrop-blur-sm transition-colors hover:bg-[color-mix(in_oklch,var(--card)_92%,var(--primary)_8%)]"
        >
          <div className="bg-primary/10 text-primary grid size-9 place-items-center rounded-md">
            <f.icon className="size-5" aria-hidden />
          </div>
          <p className="text-foreground mt-3 text-sm font-medium">{f.title}</p>
          <p className="text-muted-foreground mt-1 text-xs leading-relaxed">
            {f.body}
          </p>
        </li>
      ))}
    </ul>
  );
}

function InvitedCard({ email }: { email: string }) {
  return (
    <div className="border-border/60 bg-card/60 supports-backdrop-filter:bg-card/50 rounded-2xl border p-5 backdrop-blur-sm sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="bg-primary/10 text-primary grid size-10 shrink-0 place-items-center rounded-md">
            <Mail className="size-5" aria-hidden />
          </span>
          <div>
            <p className="text-base font-medium">Already part of a school?</p>
            <p className="text-muted-foreground mt-1 text-sm">
              Ask your administrator to invite this email and we&apos;ll link
              your account automatically:{" "}
              <span className="text-foreground font-mono">{email}</span>.
            </p>
          </div>
        </div>
        <Button asChild variant="outline" className="h-10 sm:shrink-0">
          <Link href="/">Back to home</Link>
        </Button>
      </div>
    </div>
  );
}
