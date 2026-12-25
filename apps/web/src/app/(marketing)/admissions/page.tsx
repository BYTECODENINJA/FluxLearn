import Link from "next/link";
import { ArrowRight, Mail, School } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FadeUp } from "@/components/motion/fade_up";
import { EnrollBand } from "@/components/marketing/enroll_band";
import { PageHero } from "@/components/marketing/page_hero";
import { JsonLd } from "@/components/seo/json_id";
import { APP_URL, pageMetadata } from "@/lib/seo";
import { type Route } from "next";

export const metadata = pageMetadata({
  title: "Admissions",
  description:
    "How a family joins a fluxlearn school, and how a new school opens an account, confirms email, and waits for review.",
  path: "/admissions",
});

const FAMILY = [
  "Ask the school to place the student in a class and section.",
  "The school sends an invite to the parent email.",
  "Confirm the email, then use the same login as the rest of the school.",
  "Attendance, remarks, and fees are the record the school already keeps.",
];

const SCHOOL = [
  {
    n: "01",
    title: "Create an account",
    body: "Use the enrol form. A password account needs a real email.",
  },
  {
    n: "02",
    title: "Confirm the email",
    body: "Open the link or enter the 6-digit code before you sign in.",
  },
  {
    n: "03",
    title: "Register the school",
    body: "Name the school. That application is what we review.",
  },
  {
    n: "04",
    title: "Wait for approval",
    body: "A pending school cannot open the desk until the review is done.",
  },
  {
    n: "05",
    title: "Invite people",
    body: "Add the academic year, classes, teachers, students, and parents.",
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
      name: "Admissions",
      item: `${APP_URL}/admissions`,
    },
  ],
};

export default function AdmissionsPage() {
  return (
    <>
      <JsonLd json={breadcrumbLd} />
      <PageHero
        eyebrow="Admissions"
        title="How a student or a school gets in"
        lede="Families join a school that already uses fluxlearn. A new school opens an account, confirms the email, and waits for review."
      />

      <section className="mx-auto grid w-full max-w-7xl min-w-0 gap-6 px-4 pb-8 sm:px-6 lg:grid-cols-2 lg:px-8">
        <article className="bg-card rounded-2xl p-6 shadow-sm sm:p-8">
          <span className="bg-primary/10 text-indigo grid size-11 place-items-center rounded-full">
            <Mail className="size-5" aria-hidden />
          </span>
          <h2 className="mt-4 text-2xl font-semibold tracking-tight">
            A family joining
          </h2>
          <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
            There is no public application form on this site. The school enrols
            the student.
          </p>
          <ol className="mt-6 space-y-3">
            {FAMILY.map((step, index) => (
              <li key={step} className="flex gap-3 text-sm leading-relaxed">
                <span className="text-primary font-semibold">{index + 1}</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
          <Button asChild size="lg" variant="outline" className="mt-8 h-11">
            <Link href={"/contact" as Route}>
              Write to the school
              <ArrowRight />
            </Link>
          </Button>
        </article>

        <article className="bg-card rounded-2xl p-6 shadow-sm sm:p-8">
          <span className="bg-accent/40 text-accent-foreground grid size-11 place-items-center rounded-full">
            <School className="size-5" aria-hidden />
          </span>
          <h2 className="mt-4 text-2xl font-semibold tracking-tight">
            A school opening
          </h2>
          <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
            This is the path that starts on fluxlearn. Early access does not
            skip the email check.
          </p>
          <ol className="mt-6 space-y-4">
            {SCHOOL.map((step, index) => (
              <FadeUp key={step.n} trigger="in-view" delay={(index % 3) * 0.05}>
                <li className="flex gap-3">
                  <span className="text-primary text-sm font-semibold">
                    {step.n}
                  </span>
                  <span>
                    <span className="block font-semibold">{step.title}</span>
                    <span className="text-muted-foreground mt-1 block text-sm leading-relaxed">
                      {step.body}
                    </span>
                  </span>
                </li>
              </FadeUp>
            ))}
          </ol>
          <Button asChild size="lg" className="mt-8 h-11">
            <Link href="/signup">
              Enrol today
              <ArrowRight />
            </Link>
          </Button>
        </article>
      </section>

      <section className="mx-auto w-full max-w-7xl min-w-0 px-4 py-10 sm:px-6 lg:px-8">
        <p className="text-muted-foreground max-w-2xl text-sm leading-relaxed">
          Questions about cost, parent access, or a live session are on the{" "}
          <Link
            href={"/faq" as Route}
            className="text-primary font-semibold hover:underline"
          >
            FAQ
          </Link>
          . Sample programs live under{" "}
          <Link
            href={"/academics" as Route}
            className="text-primary font-semibold hover:underline"
          >
            Academics
          </Link>
          .
        </p>
      </section>

      <EnrollBand
        title="Start with the account."
        body="Confirm the email, register the school, and we will review it before the desk opens."
      />
    </>
  );
}
