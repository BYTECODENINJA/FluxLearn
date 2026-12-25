import Image from "next/image";
import Link from "next/link";
import type { Route } from "next";
import {
  ArrowRight,
  Award,
  Clock,
  Globe,
  MonitorPlay,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { FadeUp } from "@/components/motion/fade_up";
import { EnrollBand } from "@/components/marketing/enroll_band";
import { HomeHero } from "@/components/marketing/home_hero";
import { StatValue } from "@/components/marketing/stat_value";
import { Squiggle } from "@/components/marketing/shapes";
import {
  COURSES,
  EVENTS,
  NOTES,
  PROGRAMS,
  STATS,
  WAYS,
} from "@/components/marketing/content";
import { SessionCarousel } from "@/components/marketing/session_carousel";

const PILLARS = [
  {
    icon: Globe,
    title: "World-class programs",
    body: "A full school day – classes, subjects, and terms – set up once and taught online or on campus.",
    n: "01",
  },
  {
    icon: Users,
    title: "Expert teachers",
    body: "Teachers keep their own classes, remarks, and gradebook. Families see the same record.",
    n: "02",
  },
  {
    icon: MonitorPlay,
    title: "Flexible live classes",
    body: "Live sessions, group sections, and work students finish on their own schedule.",
    n: "03",
  },
  {
    icon: Award,
    title: "Grades that stay put",
    body: "Attendance, marks, and fee receipts live with the student, not in a side spreadsheet.",
    n: "04",
  },
] as const;

const WAY_ICONS = [MonitorPlay, Users, Clock] as const;

const featured = NOTES.find((note) => note.featured) ?? NOTES[0];
const sideNotes = NOTES.filter((note) => note !== featured);

export function HomePage() {
  return (
    <>
      <HomeHero />

      <section className="mx-auto w-full max-w-7xl min-w-0 px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
        <div className="grid items-start gap-10 lg:grid-cols-[1.15fr_0.85fr]">
          <div>
            <p className="bg-accent text-accent-foreground inline-flex rounded-sm px-2.5 py-1 text-xs font-semibold tracking-wide uppercase">
              Who we are
            </p>
            <h2 className="mt-4 max-w-xl text-3xl font-semibold tracking-tight sm:text-4xl">
              A portal to a life-changing digital learning experience
            </h2>
            <p className="text-muted-foreground mt-4 max-w-xl leading-relaxed">
              fluxlearn is the school itself and the desk it runs on. Classes,
              live sessions, attendance, grades, and fees stay in one record, so
              teachers teach and families can follow along.
            </p>
          </div>
          <div className="lg:pt-10">
            <div className="flex items-center gap-3">
              <div className="flex -space-x-2" aria-hidden>
                {["A", "T", "P"].map((letter) => (
                  <span
                    key={letter}
                    className="bg-secondary text-foreground border-background grid size-10 place-items-center rounded-full border-2 text-xs font-semibold"
                  >
                    {letter}
                  </span>
                ))}
                <span className="bg-accent text-accent-foreground border-background grid size-10 place-items-center rounded-full border-2 text-sm font-semibold">
                  +
                </span>
              </div>
              <p className="text-sm font-medium">
                Schools, teachers, and families on one roster
              </p>
            </div>
            <Squiggle className="fluxlearn-squiggle text-indigo mt-4 w-28" />
          </div>
        </div>

        <div className="mt-12 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {PILLARS.map((pillar) => (
            <FadeUp
              key={pillar.title}
              trigger="in-view"
              delay={Number(pillar.n) * 0.05}
              className="h-full"
            >
              <article className="fluxlearn-lift bg-card relative h-full min-h-56 overflow-hidden rounded-2xl p-5 pb-14 shadow-sm">
                <span className="bg-primary/10 text-indigo grid size-11 place-items-center rounded-full">
                  <pillar.icon className="size-5" aria-hidden />
                </span>
                <h3 className="mt-4 text-lg font-semibold">{pillar.title}</h3>
                <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                  {pillar.body}
                </p>
                <span
                  className="text-indigo/15 pointer-events-none absolute right-3 bottom-0 text-6xl leading-none font-semibold"
                  aria-hidden
                >
                  {pillar.n}
                </span>
              </article>
            </FadeUp>
          ))}
        </div>
      </section>

      <section id="programs" className="bg-muted/60 scroll-mt-24">
        <div className="mx-auto grid w-full max-w-7xl min-w-0 gap-6 px-4 py-16 sm:px-6 sm:py-20 md:grid-cols-3 lg:px-8">
          {PROGRAMS.map((program) => (
            <article
              key={program.title}
              className="fluxlearn-lift bg-card overflow-hidden rounded-2xl shadow-sm"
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
                <h2 className="text-xl font-semibold">{program.title}</h2>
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
                  Learn more
                  <ArrowRight className="size-4" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>

      <SessionCarousel />

      <section id="events" className="scroll-mt-24">
        <div className="mx-auto w-full max-w-7xl min-w-0 px-4 pt-4 pb-16 sm:px-6 sm:pb-20 lg:px-8 lg:pb-24">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <p className="text-primary text-sm font-medium">
                Join school sessions
              </p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
                Tutorials & webinars
              </h2>
              <p className="text-muted-foreground mt-3 leading-relaxed">
                Live sessions a school can book – classes, workshops, and the
                afternoon you open the platform with your staff.
              </p>
            </div>
            <Button
              asChild
              variant="outline"
              className="h-11 shrink-0 rounded-full"
            >
              <Link href={"/events" as Route}>View all events</Link>
            </Button>
          </div>
          <div className="mt-10 grid gap-5 md:grid-cols-2">
            {EVENTS.map((event) => (
              <article
                key={event.title}
                className="fluxlearn-lift bg-card grid gap-4 rounded-2xl p-4 shadow-sm sm:grid-cols-[9rem_minmax(0,1fr)] sm:p-5"
              >
                <div
                  className={`relative aspect-[3/2] overflow-hidden rounded-xl sm:aspect-square ${event.photo ? "" : "bg-muted"}`}
                >
                  <Image
                    src={event.image}
                    alt=""
                    fill
                    sizes="144px"
                    className={
                      event.photo ? "object-cover" : "object-contain p-2"
                    }
                  />
                </div>
                <div className="min-w-0">
                  <h3 className="text-lg font-semibold">{event.title}</h3>
                  <p className="text-muted-foreground mt-1 text-sm">
                    {event.blurb}
                  </p>
                  <p className="text-muted-foreground mt-3 text-xs">
                    {event.when}
                    <span className="px-2" aria-hidden>
                      ·
                    </span>
                    {event.kind}
                  </p>
                  <p className="mt-1 text-sm font-medium">{event.meta}</p>
                  <Link
                    href={`/events/${event.slug}` as Route}
                    className="text-primary mt-3 inline-flex min-h-11 items-center gap-1 text-sm font-semibold hover:underline"
                  >
                    Session detail
                    <ArrowRight className="size-4" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-muted/60">
        <div className="mx-auto grid w-full max-w-7xl min-w-0 items-center gap-10 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:px-8 lg:py-24">
          <div className="relative aspect-[4/3] overflow-hidden rounded-[1.75rem] shadow-md">
            <Image
              src="/marketing/classroom.jpg"
              alt="A laptop open to a live class on a wooden desk"
              fill
              sizes="(min-width: 1024px) 40vw, 100vw"
              className="fluxlearn-kenburns object-cover"
            />
          </div>
          <div className="min-w-0">
            <p className="text-primary text-sm font-medium">
              Choose your favorite way to learn
            </p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
              A new learning experience, personalized for you
            </h2>
            <p className="text-muted-foreground mt-4 leading-relaxed">
              The same school day can be a live class, a section working
              together, or quiet time after hours. fluxlearn keeps all three on
              one roster.
            </p>
            {WAYS.map((way, index) => {
              const Icon = WAY_ICONS[index] ?? MonitorPlay;
              return (
                <div key={way.title} className="mt-5 flex gap-3">
                  <span className="bg-primary/10 text-primary grid size-10 shrink-0 place-items-center rounded-full">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <div>
                    <h3 className="font-semibold">{way.title}</h3>
                    <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
                      {way.body}
                    </p>
                  </div>
                </div>
              );
            })}
            <Button asChild size="lg" className="mt-8 h-11 rounded-full">
              <Link href={"/admissions" as Route}>
                Apply for enrollment
                <ArrowRight />
              </Link>
            </Button>
          </div>
        </div>
        <dl className="mx-auto grid w-full max-w-7xl min-w-0 grid-cols-2 gap-3 px-4 pb-12 sm:gap-4 sm:px-6 lg:grid-cols-4 lg:px-8">
          {STATS.map((stat, index) => {
            const Icon = [Globe, MonitorPlay, Users, Award][index] ?? Award;
            return (
              <div
                key={stat.label}
                className="bg-card flex min-w-0 flex-col rounded-2xl p-4 shadow-sm sm:p-5"
              >
                <span className="bg-primary/10 text-primary grid size-10 place-items-center rounded-full">
                  <Icon className="size-5" aria-hidden />
                </span>
                <dt className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">
                  <StatValue value={stat.value} />
                </dt>
                <dd className="text-muted-foreground mt-1 text-sm leading-snug">
                  {stat.label}
                </dd>
              </div>
            );
          })}
        </dl>
      </section>

      <section id="courses" className="scroll-mt-24">
        <div className="mx-auto w-full max-w-7xl min-w-0 px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <p className="text-primary text-sm font-medium">
                Accelerated learning
              </p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
                Explore sample programs
              </h2>
              <p className="text-muted-foreground mt-3 leading-relaxed">
                A taste of what a school can publish. These are examples, not a
                checkout - your catalog, teachers, and fees are yours.
              </p>
            </div>
            <Button
              asChild
              variant="outline"
              className="h-11 shrink-0 rounded-full"
            >
              <Link href={"/academics" as Route}>View all programs</Link>
            </Button>
          </div>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {COURSES.map((course) => (
              <article
                key={course.title}
                className="fluxlearn-lift bg-card flex flex-col overflow-hidden rounded-2xl shadow-sm"
              >
                <div className="bg-muted relative aspect-[3/2]">
                  <Image
                    src={course.image}
                    alt=""
                    fill
                    sizes="(min-width: 1024px) 30vw, (min-width: 640px) 50vw, 100vw"
                    className={
                      course.image.endsWith("classroom.jpg")
                        ? "object-cover"
                        : "object-contain p-3"
                    }
                  />
                  <span className="bg-accent text-accent-foreground absolute top-3 left-3 rounded-sm px-2 py-1 text-xs font-semibold">
                    {course.level}
                  </span>
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <h3 className="text-lg font-semibold">{course.title}</h3>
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
                    Program detail
                    <ArrowRight className="size-4" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <EnrollBand
        title="Online learning that suits your school day."
        body="Virtual classes, a real roster, and the records a principal actually asks for."
      />

      <section id="news" className="border-border scroll-mt-24 border-t">
        <div className="mx-auto w-full max-w-7xl min-w-0 px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
          <p className="text-primary text-sm font-medium">From the journal</p>
          <div className="mt-2 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
                Latest notes for school teams
              </h2>
              <p className="text-muted-foreground mt-3">
                Short guides for the people opening a school on fluxlearn.
              </p>
            </div>
            <Button
              asChild
              variant="outline"
              className="h-11 shrink-0 rounded-full"
            >
              <Link href={"/news" as Route}>Read the notes</Link>
            </Button>
          </div>
          <div className="mt-10 grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
            <article className="fluxlearn-lift bg-card overflow-hidden rounded-2xl shadow-sm">
              <div className="relative aspect-[16/9]">
                <Image
                  src={featured.image}
                  alt=""
                  fill
                  sizes="(min-width: 1024px) 50vw, 100vw"
                  className="object-cover"
                />
              </div>
              <div className="p-6">
                <p className="text-primary text-xs font-semibold tracking-wide uppercase">
                  {featured.date}
                </p>
                <h3 className="mt-3 text-2xl font-semibold">
                  <Link
                    href={featured.href as Route}
                    className="hover:text-primary"
                  >
                    {featured.title}
                  </Link>
                </h3>
                <p className="text-muted-foreground mt-2 leading-relaxed">
                  {featured.body}
                </p>
                <Link
                  href={featured.href as Route}
                  className="text-primary mt-4 inline-flex min-h-11 items-center gap-1 text-sm font-semibold hover:underline"
                >
                  Continue reading
                  <ArrowRight className="size-4" />
                </Link>
              </div>
            </article>
            <div className="flex flex-col gap-4">
              {sideNotes.map((note) => (
                <article
                  key={note.title}
                  className="fluxlearn-lift bg-card rounded-2xl p-5 shadow-sm"
                >
                  <p className="text-primary text-xs font-semibold tracking-wide uppercase">
                    {note.date}
                  </p>
                  <h3 className="mt-2 text-lg font-semibold">
                    <Link
                      href={note.href as Route}
                      className="hover:text-primary"
                    >
                      {note.title}
                    </Link>
                  </h3>
                  <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                    {note.body}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
