import Image from "next/image";
import Link from "next/link";
import type { Route } from "next";
import { ArrowRight } from "lucide-react";
import { EnrollBand } from "@/components/marketing/enroll_band";
import { PageHero } from "@/components/marketing/page_hero";
import { COURSES, PROGRAMS } from "@/components/marketing/content";
import { JsonLd } from "@/components/seo/json_id";
import { APP_URL, pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Academics",
  description:
    "fluxlearn academics for elementary, middle, and high school - sample programs a school can publish, with one roster for the week.",
  path: "/academics",
});

const breadcrumbLd = {
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: [
    { "@type": "ListItem", position: 1, name: "Home", item: `${APP_URL}/` },
    {
      "@type": "ListItem",
      position: 2,
      name: "Academics",
      item: `${APP_URL}/academics`,
    },
  ],
};

function coverClass(src: string): string {
  return src.endsWith("classroom.jpg") ? "object-cover" : "object-contain p-4";
}

export default function AcademicsPage() {
  return (
    <>
      <JsonLd json={breadcrumbLd} />
      <PageHero
        eyebrow="Academics"
        title="Programs for kindergarten through grade 12"
        lede="Three bands, then the sample courses a school can publish under them. These are examples. Your catalog, teachers, and fees stay yours."
      />

      <section
        id="programs"
        className="mx-auto grid w-full max-w-7xl min-w-0 scroll-mt-24 gap-6 px-4 pb-8 sm:px-6 md:grid-cols-3 lg:px-8"
      >
        {PROGRAMS.map((program) => (
          <article
            key={program.slug}
            className="bg-card overflow-hidden rounded-2xl shadow-sm"
          >
            <div className={`relative aspect-[4/3] ${program.tint}`}>
              <Image
                src={program.image}
                alt={program.alt}
                fill
                sizes="(min-width: 768px) 30vw, 100vw"
                className="object-contain p-4"
              />
            </div>
            <div className="p-5">
              <h2 className="text-xl font-semibold">
                <Link
                  href={`/academics/${program.slug}` as Route}
                  className="hover:text-primary"
                >
                  {program.title}
                </Link>
              </h2>
              <p className="text-primary mt-1 text-sm font-medium">
                {program.grades}
              </p>
              <p className="text-muted-foreground mt-3 text-sm leading-relaxed">
                {program.body}
              </p>
              <Link
                href={`/academics/${program.slug}` as Route}
                className="text-primary mt-4 inline-flex min-h-11 items-center gap-1 text-sm font-semibold hover:underline"
              >
                Program detail
                <ArrowRight className="size-4" />
              </Link>
            </div>
          </article>
        ))}
      </section>

      <section id="courses" className="scroll-mt-24">
        <div className="mx-auto w-full max-w-7xl min-w-0 px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            Sample courses
          </h2>
          <p className="text-muted-foreground mt-3 max-w-2xl">
            A taste of a school catalog. Nothing here has a price, because
            fluxlearn is not a course shop.
          </p>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {COURSES.map((course) => (
              <article
                key={course.slug}
                className="bg-card flex flex-col overflow-hidden rounded-2xl shadow-sm"
              >
                <div className="bg-muted relative aspect-[3/2]">
                  <Image
                    src={course.image}
                    alt=""
                    fill
                    sizes="(min-width: 1024px) 30vw, (min-width: 640px) 50vw, 100vw"
                    className={coverClass(course.image)}
                  />
                  <span className="bg-accent text-accent-foreground absolute top-3 left-3 rounded-sm px-2 py-1 text-xs font-semibold">
                    {course.level}
                  </span>
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <h3 className="text-lg font-semibold">
                    <Link
                      href={`/academics/${course.slug}` as Route}
                      className="hover:text-primary"
                    >
                      {course.title}
                    </Link>
                  </h3>
                  <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                    {course.body}
                  </p>
                  <p className="text-muted-foreground mt-4 text-xs">
                    {course.meta}
                  </p>
                  <p className="mt-3 text-sm font-medium">{course.faculty}</p>
                  <Link
                    href={`/academics/${course.slug}` as Route}
                    className="text-primary mt-4 inline-flex min-h-11 items-center gap-1 text-sm font-semibold hover:underline"
                  >
                    Course detail
                    <ArrowRight className="size-4" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
          <p className="mt-8">
            <Link
              href={"/features" as Route}
              className="text-primary inline-flex min-h-11 items-center gap-1 text-sm font-semibold hover:underline"
            >
              See the school desk
              <ArrowRight className="size-4" />
            </Link>
          </p>
        </div>
      </section>

      <EnrollBand
        title="Publish your own catalog."
        body="Open a school, add a class, and put your real programs on the roster."
      />
    </>
  );
}
