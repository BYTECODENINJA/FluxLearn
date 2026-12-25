import Link from "next/link";
import {
  ArrowRight,
  Banknote,
  BarChart3,
  Bell,
  CalendarCheck,
  ClipboardList,
  GraduationCap,
  ShieldCheck,
  Users,
  Wallet,
} from "lucide-react";
import { FadeUp } from "@/components/motion/fade_up";
import { EnrollBand } from "@/components/marketing/enroll_band";
import { PageHero } from "@/components/marketing/page_hero";
import { JsonLd } from "@/components/seo/json_id";
import { APP_URL, pageMetadata } from "@/lib/seo";
import { type Route } from "next";

export const metadata = pageMetadata({
  title: "Features",
  description:
    "The fluxlearn school desk - admissions, attendance, gradebook, fees, payroll, reports, and roles on one roster.",
  path: "/features",
});

const MODULES = [
  {
    icon: GraduationCap,
    title: "Admissions & enrollment",
    body: "Academic years, classes, and sections. Students keep their history through a transfer or a graduation.",
  },
  {
    icon: CalendarCheck,
    title: "Attendance",
    body: "Daily marking for students and staff, rolled up by class, section, and year.",
  },
  {
    icon: ClipboardList,
    title: "Gradebook & remarks",
    body: "Exams, percentage and letter grades, and a teacher remark that stays with the student.",
  },
  {
    icon: Wallet,
    title: "Fees & invoicing",
    body: "Fee plans, invoices, payments, and a PDF receipt a family can keep.",
  },
  {
    icon: Banknote,
    title: "Payroll",
    body: "Salary components for teachers and staff, with a payslip for each run.",
  },
  {
    icon: BarChart3,
    title: "Reports & dashboards",
    body: "A desk for each role, and CSV or PDF exports of attendance, grades, fees, and payroll.",
  },
  {
    icon: Bell,
    title: "Notifications",
    body: "Email when something in the school day needs a person, with a record that it was sent.",
  },
  {
    icon: ShieldCheck,
    title: "A school of its own",
    body: "Every query is scoped to one school. Phone, date of birth, and address are encrypted.",
  },
  {
    icon: Users,
    title: "Roles & permissions",
    body: "Eight roles share one login. A school can narrow what each role is allowed to do.",
  },
];

const breadcrumbLd = {
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: [
    { "@type": "ListItem", position: 1, name: "Home", item: `${APP_URL}/` },
    {
      "@type": "ListItem",
      position: 2,
      name: "Features",
      item: `${APP_URL}/features`,
    },
  ],
};

export default function FeaturesPage() {
  return (
    <>
      <JsonLd json={breadcrumbLd} />
      <PageHero
        eyebrow="The school desk"
        title="What opens after the program is chosen"
        lede="Attendance, grades, fees, and the people around a student stay on one roster. Programs themselves live under Academics."
      />

      <section className="mx-auto w-full max-w-7xl min-w-0 px-4 py-4 sm:px-6 sm:py-8 lg:px-8">
        <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          Nine modules, one login
        </h2>
        <p className="text-muted-foreground mt-3 max-w-2xl">
          Nothing here is a separate product. A school narrows what each role
          can do.
        </p>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {MODULES.map((module, index) => (
            <FadeUp
              key={module.title}
              trigger="in-view"
              delay={(index % 3) * 0.06}
              className="h-full"
            >
              <article className="bg-card h-full rounded-2xl p-6 shadow-sm">
                <span className="bg-primary/10 text-indigo grid size-11 place-items-center rounded-full">
                  <module.icon className="size-5" aria-hidden />
                </span>
                <h3 className="mt-4 text-lg font-semibold">{module.title}</h3>
                <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                  {module.body}
                </p>
              </article>
            </FadeUp>
          ))}
        </div>
        <p className="mt-8">
          <Link
            href={"/academics" as Route}
            className="text-primary inline-flex min-h-11 items-center gap-1 text-sm font-semibold hover:underline"
          >
            Browse academics
            <ArrowRight className="size-4" />
          </Link>
        </p>
      </section>

      <EnrollBand
        title="See it on a real school week."
        body="Open a school, add a class, and run a real attendance day before you commit."
      />
    </>
  );
}
