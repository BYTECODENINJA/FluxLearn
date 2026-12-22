"use client";

import Link from "next/link";
import type { Route } from "next";
import {
  ArrowRight,
  BookOpen,
  CalendarRange,
  GraduationCap,
  Layers,
} from "lucide-react";
import { useAuth } from "@/providers/auth_provider";
import { PageHeader } from "@/components/layout/page_header";
import { DataCard } from "@/components/data/data_card";
import { Button } from "@/components/ui/button";
import {
  currentYear,
  useAcademicYears,
  useClasses,
  useSections,
  useSubjects,
} from "@/lib/school_data";

const SETUP = [
  {
    label: "Academic years",
    description:
      "Set the current year that groups your classes and enrollments.",
    href: "/app/academic-years" as Route,
    icon: CalendarRange,
  },
  {
    label: "Subjects",
    description: "Define the subjects taught across your school.",
    href: "/app/subjects" as Route,
    icon: BookOpen,
  },
  {
    label: "Classes & sections",
    description: "Organise classes into sections and assign teachers.",
    href: "/app/classes" as Route,
    icon: GraduationCap,
  },
] as const;

export default function SchoolDashboardPage() {
  const { user } = useAuth();
  const years = useAcademicYears();
  const subjects = useSubjects();
  const classes = useClasses();
  const sections = useSections();
  const activeYear = currentYear(years.data);

  const stats = [
    {
      label: "Academic years",
      value: years.data.length,
      href: "/app/academic-years" as Route,
    },
    {
      label: "Subjects",
      value: subjects.data.length,
      href: "/app/subjects" as Route,
    },
    {
      label: "Classes",
      value: classes.data.length,
      href: "/app/classes" as Route,
    },
    {
      label: "Sections",
      value: sections.data.length,
      href: "/app/classes" as Route,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome back${user?.firstName ? `, ${user.firstName}` : ""}`}
        description={
          activeYear
            ? `Current academic year: ${activeYear.name}. Set up your school structure from here.`
            : "Set up your school structure: start with an academic year, then add subjects, classes, and sections."
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map(({ label, value, href }) => (
          <Link key={label} href={href} className="group">
            <DataCard className="group-hover:border-primary/40 h-full transition-colors">
              <div className="flex items-start justify-between gap-3 p-5">
                <div>
                  <p className="text-muted-foreground text-xs font-medium">
                    {label}
                  </p>
                  <p className="mt-2 text-3xl font-semibold tabular-nums">
                    {value}
                  </p>
                </div>
                <ArrowRight
                  className="text-muted-foreground group-hover:text-primary size-4"
                  aria-hidden
                />
              </div>
            </DataCard>
          </Link>
        ))}
      </div>

      <DataCard
        title="School setup"
        description="Work through these in order to get your school ready."
      >
        <div className="divide-border divide-y">
          {SETUP.map(({ label, description, href, icon: Icon }) => (
            <div
              key={label}
              className="flex items-center justify-between gap-4 p-5"
            >
              <div className="flex min-w-0 items-start gap-3">
                <Icon
                  className="text-primary mt-0.5 size-5 shrink-0"
                  aria-hidden
                />
                <div className="min-w-0">
                  <p className="font-medium">{label}</p>
                  <p className="text-muted-foreground text-sm">{description}</p>
                </div>
              </div>
              <Button asChild size="sm" variant="outline">
                <Link href={href}>Open</Link>
              </Button>
            </div>
          ))}
        </div>
      </DataCard>

      <div className="text-muted-foreground flex items-center gap-2 text-xs">
        <Layers className="size-3.5" aria-hidden />
        <span>Open a class to manage its sections and enrollments.</span>
      </div>
    </div>
  );
}
