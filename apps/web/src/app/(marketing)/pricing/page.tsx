import { Fragment } from "react";
import Link from "next/link";
import { ArrowRight, Check, Minus, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FadeUp } from "@/components/motion/fade_up";
import { JsonLd } from "@/components/seo/json_id";
import { APP_URL, pageMetadata } from "@/lib/seo";
import { type Route } from "next";

export const metadata = pageMetadata({
  title: "Pricing",
  description:
    "fluxlearn pricing follows active students. Early access is free, Growth is $1.50 per student each month, and staff and parents are not a seat.",
  path: "/pricing",
});

const shell = "mx-auto w-full min-w-0 max-w-7xl px-4 sm:px-6 lg:px-8";

const PLANS = [
  {
    name: "Starter",
    fit: "A small school or coaching center opening its first roster.",
    price: "Free",
    period: "during early access",
    cta: "Start your school",
    href: "/signup" as const,
    highlight: false,
    features: [
      "Up to 250 active students",
      "Unlimited staff seats",
      "Admissions, attendance, and remarks",
      "Gradebook with letter and percentage",
      "Email and the audit log",
    ],
  },
  {
    name: "Growth",
    fit: "An established school that invoices families and pays staff.",
    price: "$1.50",
    period: "per active student / month",
    cta: "Start your school",
    href: "/signup" as const,
    highlight: true,
    features: [
      "Unlimited students and staff",
      "Everything in Starter",
      "Fees, invoices, and PDF receipts",
      "Payroll for teachers and staff",
      "Reports, parent access, and priority email",
    ],
  },
  {
    name: "Enterprise",
    fit: "A group of campuses that needs one review across schools.",
    price: "Custom",
    period: "a quote for your campuses",
    cta: "Talk to sales",
    href: "/contact" as const,
    highlight: false,
    features: [
      "Everything in Growth",
      "More than one school under one admin",
      "Custom sign-in for the group",
      "A written support agreement",
      "Onboarding and data-residency options",
    ],
  },
] as const;

type Cell = boolean | string;

const COMPARE: {
  group: string;
  rows: { label: string; cells: [Cell, Cell, Cell] }[];
}[] = [
  {
    group: "The school day",
    rows: [
      { label: "Admissions and enrollment", cells: [true, true, true] },
      { label: "Attendance and remarks", cells: [true, true, true] },
      { label: "Gradebook, letter and percentage", cells: [true, true, true] },
      { label: "Fees, invoices, PDF receipts", cells: [false, true, true] },
      { label: "Payroll", cells: [false, true, true] },
      { label: "Reports and dashboards", cells: [false, true, true] },
      { label: "Parent access and notifications", cells: [false, true, true] },
    ],
  },
  {
    group: "People",
    rows: [
      {
        label: "Active students",
        cells: ["Up to 250", "Unlimited", "Unlimited"],
      },
      { label: "Staff seats", cells: ["Unlimited", "Unlimited", "Unlimited"] },
      {
        label: "Parents and graduates billed",
        cells: ["Never", "Never", "Never"],
      },
    ],
  },
  {
    group: "The school",
    rows: [
      { label: "Schools on the account", cells: ["One", "One", "A group"] },
      { label: "Audit log", cells: [true, true, true] },
      { label: "Priority email support", cells: [false, true, true] },
      { label: "Dedicated onboarding", cells: [false, false, true] },
      { label: "Custom sign-in", cells: [false, false, true] },
      { label: "Data residency options", cells: [false, false, true] },
      { label: "Written support agreement", cells: [false, false, true] },
    ],
  },
  {
    group: "Price",
    rows: [
      {
        label: "What you pay",
        cells: ["Free in early access", "$1.50 / student", "Quote"],
      },
      { label: "Setup fee", cells: ["None", "None", "None"] },
    ],
  },
];

const FACTS = [
  { value: "1", label: "Login for the whole week" },
  { value: "0", label: "Seat fee for parents or staff" },
  { value: "30", label: "Days' notice before a charge" },
  { value: "CSV", label: "Export if you leave" },
];

const breadcrumbLd = {
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: [
    { "@type": "ListItem", position: 1, name: "Home", item: `${APP_URL}/` },
    {
      "@type": "ListItem",
      position: 2,
      name: "Pricing",
      item: `${APP_URL}/pricing`,
    },
  ],
};

const offerLd = {
  "@context": "https://schema.org",
  "@type": "Product",
  name: "fluxlearn",
  description:
    "School desk priced per active student. Staff and parents are not a seat.",
  brand: { "@type": "Brand", name: "fluxlearn" },
  offers: [
    {
      "@type": "Offer",
      name: "Starter",
      price: "0",
      priceCurrency: "USD",
      description: "Free during early access, up to 250 active students.",
      url: `${APP_URL}/pricing`,
    },
    {
      "@type": "Offer",
      name: "Growth",
      price: "1.50",
      priceCurrency: "USD",
      description: "Per active student each month after early access.",
      url: `${APP_URL}/pricing`,
    },
  ],
};

function CellMark({ value }: { value: Cell }) {
  if (value === true) {
    return (
      <Check className="text-primary mx-auto size-4" aria-label="Included" />
    );
  }
  if (value === false) {
    return (
      <Minus
        className="text-muted-foreground mx-auto size-4"
        aria-label="Not included"
      />
    );
  }
  return <span className="text-sm font-medium">{value}</span>;
}

export default function PricingPage() {
  return (
    <>
      <JsonLd json={breadcrumbLd} />
      <JsonLd json={offerLd} />

      <header className={`${shell} py-14 sm:py-16 lg:py-20`}>
        <p className="bg-accent text-accent-foreground inline-flex rounded-sm px-2.5 py-1 text-xs font-semibold tracking-wide uppercase">
          Free during early access
        </p>
        <h1 className="mt-4 max-w-3xl text-4xl leading-[1.12] font-bold tracking-tight text-balance sm:text-5xl">
          Plans that follow the roster
        </h1>
        <p className="text-muted-foreground mt-4 max-w-2xl text-base leading-relaxed text-pretty sm:text-lg">
          Pick a plan in a few seconds. You pay for active students. Staff,
          parents, and graduates are not a seat. The comparison below is the
          full list, on this page.
        </p>
      </header>

      <section className={`${shell} pb-8`}>
        <div className="grid items-stretch gap-5 lg:grid-cols-3">
          {PLANS.map((plan, index) => (
            <FadeUp
              key={plan.name}
              trigger="in-view"
              delay={index * 0.06}
              className="h-full"
            >
              <article
                className={
                  "relative flex h-full flex-col rounded-2xl p-6 shadow-sm sm:p-7 " +
                  (plan.highlight ? "bg-card ring-primary ring-2" : "bg-card")
                }
              >
                {plan.highlight ? (
                  <span className="bg-accent text-accent-foreground absolute -top-3 left-6 inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold shadow-sm">
                    <Sparkles className="size-3" aria-hidden />
                    Most schools
                  </span>
                ) : null}
                <h2 className="text-lg font-semibold">{plan.name}</h2>
                <p className="text-muted-foreground mt-2 min-h-12 text-sm leading-relaxed">
                  {plan.fit}
                </p>
                <p className="mt-6 text-4xl font-bold tracking-tight">
                  {plan.price}
                </p>
                <p className="text-muted-foreground mt-1 text-sm">
                  {plan.period}
                </p>
                <Button
                  asChild
                  size="lg"
                  variant={plan.highlight ? "default" : "outline"}
                  className="mt-6 h-11 w-full rounded-full"
                >
                  <Link href={plan.href as Route}>{plan.cta}</Link>
                </Button>
                <ul className="mt-6 space-y-3 text-sm">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2">
                      <Check
                        className="text-primary mt-0.5 size-4 shrink-0"
                        aria-hidden
                      />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
                <a
                  href="#compare"
                  className="text-primary mt-6 inline-flex min-h-11 items-center gap-1 text-sm font-semibold hover:underline"
                >
                  Compare all features
                  <ArrowRight className="size-4" />
                </a>
              </article>
            </FadeUp>
          ))}
        </div>
        <div className="bg-muted/70 mt-5 flex flex-col gap-4 rounded-2xl p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
          <div className="max-w-xl">
            <h2 className="text-xl font-semibold">A package of your own</h2>
            <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
              More than one campus, or a requirement the three plans do not
              name. Tell us the roster and we will answer with a quote.
            </p>
          </div>
          <Button
            asChild
            size="lg"
            variant="outline"
            className="h-11 shrink-0 rounded-full"
          >
            <Link href={"/contact" as Route}>Talk to us</Link>
          </Button>
        </div>
      </section>

      <section className={`${shell} py-10`}>
        <h2 className="text-sm font-semibold tracking-wide uppercase">
          The same on every plan
        </h2>
        <dl className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {FACTS.map((fact) => (
            <div key={fact.label} className="bg-card rounded-2xl p-5 shadow-sm">
              <dt className="text-muted-foreground text-sm">{fact.label}</dt>
              <dd className="mt-2 text-3xl font-semibold tracking-tight">
                {fact.value}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section id="compare" className={`${shell} scroll-mt-24 pb-16 sm:pb-20`}>
        <div className="max-w-2xl">
          <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            Compare the plans
          </h2>
          <p className="text-muted-foreground mt-3 leading-relaxed">
            The same rows, side by by side. A check is included. A dash is not
            on that plan.
          </p>
        </div>

        <p className="text-muted-foreground mt-6 text-sm lg:hidden">
          Swipe sideways to compare Growth and Enterprise.
        </p>
        <div className="mt-4 overflow-x-auto lg:mt-8">
          <table className="w-full min-w-[44rem] border-separate border-spacing-0 text-left">
            <caption className="sr-only">
              fluxlearn plans compared by feature
            </caption>
            <thead>
              <tr>
                <th
                  scope="col"
                  className="bg-background sticky left-0 z-10 w-[34%] p-3 text-sm font-medium"
                >
                  Feature
                </th>
                {PLANS.map((plan) => (
                  <th
                    key={plan.name}
                    scope="col"
                    className={
                      "p-3 text-center text-sm font-semibold " +
                      (plan.highlight ? "bg-primary/10 rounded-t-xl" : "")
                    }
                  >
                    <span className="block">{plan.name}</span>
                    <Link
                      href={plan.href as Route}
                      className="text-primary mt-1 inline-flex min-h-11 items-center text-xs font-semibold hover:underline"
                    >
                      {plan.cta}
                    </Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {COMPARE.map((section) => (
                <Fragment key={section.group}>
                  <tr>
                    <th
                      scope="colgroup"
                      colSpan={4}
                      className="text-muted-foreground bg-muted/60 px-3 py-2 text-xs font-semibold tracking-wide uppercase"
                    >
                      {section.group}
                    </th>
                  </tr>
                  {section.rows.map((row) => (
                    <tr key={row.label} className="border-border border-b">
                      <th
                        scope="row"
                        className="bg-background border-border sticky left-0 border-b p-3 text-sm font-medium"
                      >
                        {row.label}
                      </th>
                      {row.cells.map((cell, index) => {
                        const plan = PLANS[index];
                        if (!plan) return null;
                        return (
                          <td
                            key={`${row.label}-${plan.name}`}
                            className={
                              "border-border border-b p-3 text-center " +
                              (plan.highlight ? "bg-primary/10" : "")
                            }
                          >
                            <CellMark value={cell} />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="bg-muted/60">
        <div
          className={`${shell} flex flex-col gap-6 py-16 sm:flex-row sm:items-end sm:justify-between sm:py-20`}
        >
          <div className="max-w-xl">
            <h2 className="text-3xl font-semibold tracking-tight">
              Questions before you choose
            </h2>
            <p className="text-muted-foreground mt-3 leading-relaxed">
              Who counts as an active student, when early access ends, and what
              you can export. The answers live on their own page, grouped the
              way a school asks them.
            </p>
          </div>
          <Button asChild size="lg" className="h-11 shrink-0 rounded-full">
            <Link href={"/faq#pricing" as Route}>
              Open the FAQ
              <ArrowRight />
            </Link>
          </Button>
        </div>
      </section>
    </>
  );
}
