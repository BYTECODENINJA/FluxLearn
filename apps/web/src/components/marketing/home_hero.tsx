import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import type { Route } from "next";
import { ArrowRight, Award, MonitorPlay, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FadeUp } from "@/components/motion/fade_up";
import { BannerParticles } from "@/components/marketing/banner_particles";
import { HeroRecordCard } from "@/components/marketing/hero_record_card";

const STRIP = [
  {
    title: "Live classes",
    href: "/features",
    icon: MonitorPlay,
    hot: false,
  },
  {
    title: "Gradebook",
    href: "/features",
    icon: Award,
    hot: true,
  },
  {
    title: "Family access",
    href: "/features",
    icon: Users,
    hot: false,
  },
] as const;

function Doodle({
  className,
  children,
}: {
  className: string;
  children: ReactNode;
}) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      {children}
    </svg>
  );
}

export function HomeHero() {
  return (
    <section className="relative isolate overflow-hidden bg-[color-mix(in_oklch,var(--primary)_9%,var(--background))]">
      <BannerParticles />
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <Doodle className="fluxlearn-drift text-primary absolute top-24 left-[6%] hidden size-10 sm:block">
          <circle
            cx="24"
            cy="24"
            r="8"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          />
          <path
            d="M24 8v6M24 34v6M8 24h6M34 24h6"
            stroke="currentColor"
            strokeWidth="2"
          />
        </Doodle>
        <Doodle className="fluxlearn-float text-accent absolute top-16 right-[8%] hidden size-8 md:block">
          <path
            d="M24 6l4 12h12l-10 8 4 12-10-7-10 7 4-12L8 18h12z"
            fill="currentColor"
          />
        </Doodle>
        <Doodle className="fluxlearn-drift-late text-indigo absolute bottom-36 left-[12%] hidden size-9 lg:block">
          <ellipse
            cx="24"
            cy="24"
            rx="10"
            ry="6"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          />
          <ellipse
            cx="24"
            cy="24"
            rx="16"
            ry="4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            transform="rotate(-20 24 24)"
          />
        </Doodle>
        <Doodle className="fluxlearn-float text-primary absolute right-[10%] bottom-28 hidden size-8 lg:block">
          <path
            d="M10 30c8-14 20-14 28 0"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          />
          <circle cx="34" cy="16" r="4" fill="currentColor" />
        </Doodle>
      </div>

      <div className="relative z-10 mx-auto w-full max-w-7xl min-w-0 px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
        <div className="mx-auto max-w-2xl text-center">
          <FadeUp>
            <h1 className="text-4xl leading-[1.08] font-bold tracking-tight text-balance sm:text-5xl lg:text-6xl">
              Smart education that helps you grow
              <span
                className="text-accent ml-2 inline-block align-top text-2xl sm:text-3xl"
                aria-hidden
              >
                +
              </span>
            </h1>
          </FadeUp>
          <FadeUp delay={0.08}>
            <p className="text-muted-foreground mx-auto mt-4 max-w-md text-base sm:text-lg">
              Interactive classes and a flexible learning experience for
              students of every age.
            </p>
          </FadeUp>
          <FadeUp delay={0.16}>
            <Button asChild size="lg" className="mt-6 h-11 rounded-full px-6">
              <Link href="/signup">
                Get started
                <ArrowRight />
              </Link>
            </Button>
          </FadeUp>
        </div>

        <div className="mt-10 grid grid-cols-2 items-center gap-x-4 gap-y-8 lg:mt-14 lg:grid-cols-[minmax(0,1fr)_minmax(14rem,22rem)_minmax(0,1fr)] lg:gap-8">
          <FadeUp delay={0.1} className="lg:col-start-1 lg:row-start-1">
            <div className="relative mx-auto aspect-square w-full max-w-64">
              <div
                className="bg-primary absolute inset-x-2 top-3 bottom-0 rounded-full"
                aria-hidden
              />
              <div className="border-background relative aspect-square overflow-hidden rounded-full border-4 shadow-lg">
                <Image
                  src="/marketing/hero.jpg"
                  alt="A student holding a tablet in a classroom"
                  fill
                  priority
                  sizes="(min-width: 1024px) 280px, 45vw"
                  className="object-cover object-[70%_20%]"
                />
              </div>
            </div>
          </FadeUp>

          <FadeUp delay={0.14} className="lg:col-start-3 lg:row-start-1">
            <div className="relative mx-auto aspect-square w-full max-w-64">
              <div
                className="bg-accent absolute inset-x-0 top-0 bottom-3 rounded-full"
                aria-hidden
              />
              <div className="border-background relative aspect-square overflow-hidden rounded-full border-4 shadow-lg">
                <Image
                  src="/marketing/classroom.jpg"
                  alt="A laptop open to a live class"
                  fill
                  sizes="(min-width: 1024px) 280px, 45vw"
                  className="object-cover object-center"
                />
              </div>
            </div>
          </FadeUp>

          <div className="col-span-2 lg:col-span-1 lg:col-start-2 lg:row-start-1">
            <HeroRecordCard />
          </div>
        </div>

        <FadeUp trigger="in-view" className="mt-10 lg:mt-14">
          <div className="bg-indigo-deep grid gap-3 rounded-3xl p-3 text-white shadow-lg sm:p-4 md:grid-cols-[minmax(0,0.85fr)_repeat(3,minmax(0,1fr))] md:items-stretch md:gap-2">
            <div className="px-3 py-3 sm:px-4">
              <h2 className="text-lg font-semibold">Programs</h2>
              <p className="mt-1 text-sm text-white/75">
                A full school day, set up once and taught online or on campus.
              </p>
            </div>
            {STRIP.map((item) => (
              <Link
                key={item.title}
                href={item.href as Route}
                className={
                  item.hot
                    ? "bg-primary text-primary-foreground flex min-h-28 flex-col justify-between rounded-2xl p-4"
                    : "flex min-h-28 flex-col justify-between rounded-2xl p-4 hover:bg-white/10"
                }
              >
                <span
                  className={
                    item.hot
                      ? "bg-primary-foreground/15 grid size-10 place-items-center rounded-xl"
                      : "grid size-10 place-items-center rounded-xl bg-white/10"
                  }
                >
                  <item.icon className="size-5" aria-hidden />
                </span>
                <span className="mt-4">
                  <span className="block font-semibold">{item.title}</span>
                  <span className="mt-1 inline-flex items-center gap-1 text-xs font-medium opacity-80">
                    Learn more
                    <ArrowRight className="size-3.5" />
                  </span>
                </span>
              </Link>
            ))}
          </div>
        </FadeUp>
      </div>
    </section>
  );
}
