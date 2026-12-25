import Image from "next/image";
import Link from "next/link";
import type { Route } from "next";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EnrollBand } from "@/components/marketing/enroll_band";
import { COURSES, PROGRAMS } from "@/components/marketing/content";

const shell = "mx-auto w-full min-w-0 max-w-7xl px-4 sm:px-6 lg:px-8";

function Crumb({ href, children }: { href?: Route; children: string }) {
  if (!href) {
    return <span className="text-foreground">{children}</span>;
  }
  return (
    <Link href={href} className="hover:text-foreground">
      {children}
    </Link>
  );
}

function Breadcrumb({ current }: { current: string }) {
  return (
    <nav
      aria-label="Breadcrumb"
      className="text-muted-foreground flex flex-wrap items-center gap-2 text-sm"
    >
      <Crumb href="/">Home</Crumb>
      <span aria-hidden>/</span>
      <Crumb href={"/academics" as Route}>Academics</Crumb>
      <span aria-hidden>/</span>
      <Crumb>{current}</Crumb>
    </nav>
  );
}

function coverClass(src: string): string {
  return src.endsWith("classroom.jpg") ? "object-cover" : "object-contain p-4";
}

export function AcademicDetail({ slug }: { slug: string }) {
  const program = PROGRAMS.find((item) => item.slug === slug);
  if (program) return <ProgramView program={program} />;
  const course = COURSES.find((item) => item.slug === slug);
  if (course) return <CourseView course={course} />;
  return null;
}

function ProgramView({ program }: { program: (typeof PROGRAMS)[number] }) {
  const courses = COURSES.filter((course) => course.level === program.level);
  const others = PROGRAMS.filter((item) => item.slug !== program.slug);

  return (
    <>
      <article>
        <header className={`${shell} py-12 sm:py-16 lg:py-20`}>
          <Breadcrumb current={program.title} />
          <div className="mt-8 grid items-center gap-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-12">
            <div className="min-w-0">
              <p className="bg-accent text-accent-foreground inline-flex rounded-sm px-2.5 py-1 text-xs font-semibold tracking-wide uppercase">
                {program.grades}
              </p>
              <h1 className="mt-4 text-4xl leading-[1.12] font-bold tracking-tight text-balance sm:text-5xl">
                {program.title}
              </h1>
              <p className="text-muted-foreground mt-4 max-w-xl text-base leading-relaxed text-pretty sm:text-lg">
                {program.body}
              </p>
              <ul className="mt-6 flex flex-wrap gap-2">
                {program.subjects.map((subject) => (
                  <li
                    key={subject}
                    className="bg-card text-foreground rounded-full px-3 py-1.5 text-sm font-medium shadow-sm"
                  >
                    {subject}
                  </li>
                ))}
              </ul>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Button asChild size="lg" className="h-11">
                  <Link href={"/admissions" as Route}>
                    How to enrol
                    <ArrowRight />
                  </Link>
                </Button>
                <Button asChild size="lg" variant="outline" className="h-11">
                  <Link href={"/academics" as Route}>All academics</Link>
                </Button>
              </div>
            </div>
            <div
              className={`relative aspect-[4/3] overflow-hidden rounded-[1.75rem] ${program.tint}`}
            >
              <Image
                src={program.image}
                alt={program.alt}
                fill
                priority
                sizes="(min-width: 1024px) 36rem, 100vw"
                className="object-contain p-6 sm:p-8"
              />
            </div>
          </div>
        </header>

        <section className={`${shell} pb-16 sm:pb-20`}>
          <div className="grid gap-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-14">
            <div className="min-w-0">
              <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
                How this band runs
              </h2>
              <div className="text-muted-foreground mt-4 space-y-4 text-base leading-relaxed">
                {program.paragraphs.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
              </div>
            </div>
            <ol className="grid gap-4 sm:grid-cols-3 lg:grid-cols-1">
              {program.week.map((part, index) => (
                <li
                  key={part.title}
                  className="bg-card min-w-0 rounded-2xl p-5 shadow-sm"
                >
                  <p className="text-primary text-sm font-semibold">
                    0{index + 1}
                  </p>
                  <h3 className="mt-2 text-lg font-semibold">{part.title}</h3>
                  <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                    {part.body}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="bg-muted/60">
          <div className={`${shell} py-16 sm:py-20`}>
            <div className="max-w-2xl">
              <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
                Sample courses in this band
              </h2>
              <p className="text-muted-foreground mt-3 leading-relaxed">
                Examples a school can publish in this band. They are not a
                checkout, and they do not have a price here.
              </p>
            </div>
            <div className="mt-10 grid gap-5 sm:grid-cols-2">
              {courses.map((course) => (
                <article
                  key={course.slug}
                  className="bg-card overflow-hidden rounded-2xl shadow-sm"
                >
                  <div className="bg-muted relative aspect-[16/9]">
                    <Image
                      src={course.image}
                      alt=""
                      fill
                      sizes="(min-width: 1024px) 36rem, 100vw"
                      className={coverClass(course.image)}
                    />
                    <span className="bg-accent text-accent-foreground absolute top-3 left-3 rounded-sm px-2 py-1 text-xs font-semibold">
                      {course.level}
                    </span>
                  </div>
                  <div className="p-5 sm:p-6">
                    <h3 className="text-xl font-semibold">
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
                    <p className="mt-2 text-sm font-medium">{course.faculty}</p>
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
          </div>
        </section>

        <section className={`${shell} py-16 sm:py-20`}>
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Other bands
          </h2>
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {others.map((item) => (
              <Link
                key={item.slug}
                href={`/academics/${item.slug}` as Route}
                className="bg-card hover:bg-muted flex min-h-11 items-center justify-between gap-4 rounded-2xl p-5 shadow-sm"
              >
                <span className="min-w-0">
                  <span className="block font-semibold">{item.title}</span>
                  <span className="text-muted-foreground mt-1 block text-sm">
                    {item.grades}
                  </span>
                </span>
                <ArrowRight className="text-primary size-4 shrink-0" />
              </Link>
            ))}
          </div>
        </section>
      </article>
      <EnrollBand
        title="Open this week on your roster."
        body="This band is a sample. Your school names the classes, the teachers, and the fee."
      />
    </>
  );
}

function CourseView({ course }: { course: (typeof COURSES)[number] }) {
  const program = PROGRAMS.find((item) => item.level === course.level);
  const siblings = COURSES.filter(
    (item) => item.level === course.level && item.slug !== course.slug
  );

  return (
    <>
      <article>
        <header className={`${shell} py-12 sm:py-16 lg:py-20`}>
          <Breadcrumb current={course.title} />
          <div className="mt-8 grid items-center gap-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-12">
            <div className="min-w-0">
              <p className="bg-accent text-accent-foreground inline-flex rounded-sm px-2.5 py-1 text-xs font-semibold tracking-wide uppercase">
                {course.level}
              </p>
              <h1 className="mt-4 text-4xl leading-[1.12] font-bold tracking-tight text-balance sm:text-5xl">
                {course.title}
              </h1>
              <p className="text-muted-foreground mt-4 max-w-xl text-base leading-relaxed text-pretty sm:text-lg">
                {course.body}
              </p>
              <dl className="mt-6 grid gap-4 sm:grid-cols-2">
                <div>
                  <dt className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
                    Length
                  </dt>
                  <dd className="mt-1 text-sm font-medium">{course.meta}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
                    Faculty
                  </dt>
                  <dd className="mt-1 text-sm font-medium">{course.faculty}</dd>
                </div>
              </dl>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                {program ? (
                  <Button asChild size="lg" className="h-11">
                    <Link href={`/academics/${program.slug}` as Route}>
                      {program.grades}
                      <ArrowRight />
                    </Link>
                  </Button>
                ) : null}
                <Button asChild size="lg" variant="outline" className="h-11">
                  <Link href={"/academics" as Route}>All academics</Link>
                </Button>
              </div>
            </div>
            <div
              className={`relative aspect-[4/3] overflow-hidden rounded-[1.75rem] ${course.image.endsWith("classroom.jpg") ? "bg-muted" : "bg-primary/10"}`}
            >
              <Image
                src={course.image}
                alt={`${course.title}, ${course.level}`}
                fill
                priority
                sizes="(min-width: 1024px) 36rem, 100vw"
                className={
                  course.image.endsWith("classroom.jpg")
                    ? "object-cover"
                    : "object-contain p-6 sm:p-8"
                }
              />
            </div>
          </div>
        </header>

        <section className={`${shell} pb-16 sm:pb-20`}>
          <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            What this sample covers
          </h2>
          <p className="text-muted-foreground mt-3 max-w-2xl leading-relaxed">
            A sketch of the course, not a syllabus you can buy. The school that
            publishes it sets the teacher and the fee.
          </p>
          <ol className="mt-8 grid gap-4 md:grid-cols-3">
            {course.points.map((point, index) => (
              <li
                key={point}
                className="bg-card min-w-0 rounded-2xl p-5 shadow-sm"
              >
                <p className="text-primary text-sm font-semibold">
                  0{index + 1}
                </p>
                <p className="mt-2 text-sm leading-relaxed">{point}</p>
              </li>
            ))}
          </ol>
        </section>

        {siblings.length > 0 ? (
          <section className={`${shell} pb-16 sm:pb-20`}>
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              More in {course.level.toLowerCase()}
            </h2>
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              {siblings.map((item) => (
                <Link
                  key={item.slug}
                  href={`/academics/${item.slug}` as Route}
                  className="bg-card hover:bg-muted flex min-h-11 items-center justify-between gap-4 rounded-2xl p-5 shadow-sm"
                >
                  <span className="min-w-0">
                    <span className="block font-semibold">{item.title}</span>
                    <span className="text-muted-foreground mt-1 block text-sm">
                      {item.meta}
                    </span>
                  </span>
                  <ArrowRight className="text-primary size-4 shrink-0" />
                </Link>
              ))}
            </div>
          </section>
        ) : null}
      </article>
      <EnrollBand
        title="Publish the real version of this course."
        body="fluxlearn keeps the roster. Your school writes the syllabus."
      />
    </>
  );
}
