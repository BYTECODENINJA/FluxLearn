import Image from "next/image";
import { Heart, Lock, Sparkles, Users } from "lucide-react";
import { FadeUp } from "@/components/motion/fade_up";
import { EnrollBand } from "@/components/marketing/enroll_band";
import { PageHero } from "@/components/marketing/page_hero";
import { JsonLd } from "@/components/seo/json_id";
import { APP_URL, pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "About",
  description:
    "fluxlearn is an online school platform - classes, attendance, grades, and fees in one record for teachers, students, and families.",
  path: "/about",
});

const VALUES = [
  {
    icon: Heart,
    n: "01",
    title: "Built for the school day",
    body: "Every screen starts with the teacher, the parent, or the front office. The audit log is there so a principal can see what changed.",
  },
  {
    icon: Lock,
    n: "02",
    title: "Each school stays its own",
    body: "Every record belongs to one school. A class list, a grade, or a fee never leaks into another campus.",
  },
  {
    icon: Sparkles,
    n: "03",
    title: "Calm enough to use at 8 a.m.",
    body: "The same cyan, yellow, and indigo run through the public site and the school desk, in light and in dark.",
  },
  {
    icon: Users,
    n: "04",
    title: "The whole week in one place",
    body: "Admissions, attendance, grades, fees, and payroll share one roster. Empty states and small screens are part of the product, not a later pass.",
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
      name: "About",
      item: `${APP_URL}/about`,
    },
  ],
};

export default function AboutPage() {
  return (
    <>
      <JsonLd json={breadcrumbLd} />
      <PageHero
        eyebrow="About fluxlearn"
        title="A school platform that helps you grow"
        lede="fluxlearn is the online school and the desk it runs on. Teachers teach. Families follow the week. The front office keeps one record."
      />

      <section className="mx-auto grid w-full max-w-7xl min-w-0 items-center gap-10 px-4 pb-16 sm:px-6 lg:grid-cols-2 lg:px-8 lg:pb-20">
        <div className="relative aspect-[4/3] overflow-hidden rounded-[1.75rem] shadow-md">
          <Image
            src="/marketing/classroom.jpg"
            alt="A laptop open to a live class on a wooden desk"
            fill
            sizes="(min-width: 1024px) 48vw, 100vw"
            className="object-cover"
          />
        </div>
        <div className="min-w-0">
          <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            The story
          </h2>
          <p className="text-muted-foreground mt-5 leading-relaxed">
            Schools were holding the week together with a dozen tools and a
            spreadsheet that only one person understood. fluxlearn is the single
            place for the class, the live session, the mark, and the fee.
          </p>
          <p className="text-muted-foreground mt-4 leading-relaxed">
            It is built for a school that teaches online, on campus, or both.
            The public site is the front door. The desk behind it is the same
            school.
          </p>
          <dl className="mt-8 grid grid-cols-2 gap-4">
            {[
              ["8", "Roles, one login"],
              ["9", "Modules in the school day"],
              ["1", "Record per student"],
              ["2", "Light and dark themes"],
            ].map(([value, label]) => (
              <div key={label} className="bg-card rounded-2xl p-4 shadow-sm">
                <dt className="text-primary text-3xl font-semibold">{value}</dt>
                <dd className="text-muted-foreground mt-1 text-sm">{label}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="bg-muted/60">
        <div className="mx-auto w-full max-w-7xl min-w-0 px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <h2 className="max-w-xl text-3xl font-semibold tracking-tight sm:text-4xl">
            What we care about
          </h2>
          <p className="text-muted-foreground mt-3 max-w-2xl">
            The rules behind the school day, from who can see a grade to how a
            page sits on a phone.
          </p>
          <div className="mt-10 grid gap-4 sm:grid-cols-2">
            {VALUES.map((value, index) => (
              <FadeUp
                key={value.title}
                trigger="in-view"
                delay={index * 0.06}
                className="h-full"
              >
                <article className="bg-card relative h-full overflow-hidden rounded-2xl p-6 pb-14 shadow-sm">
                  <span className="bg-primary/10 text-indigo grid size-11 place-items-center rounded-full">
                    <value.icon className="size-5" aria-hidden />
                  </span>
                  <h3 className="mt-4 text-lg font-semibold">{value.title}</h3>
                  <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                    {value.body}
                  </p>
                  <span
                    className="text-indigo/15 pointer-events-none absolute right-4 bottom-1 text-5xl font-semibold"
                    aria-hidden
                  >
                    {value.n}
                  </span>
                </article>
              </FadeUp>
            ))}
          </div>
        </div>
      </section>

      <div className="pt-16">
        <EnrollBand
          title="Bring your school onboard."
          body="Apply for a school. A person reviews it and writes back within one business day."
        />
      </div>
    </>
  );
}
