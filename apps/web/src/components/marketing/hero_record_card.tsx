"use client";

import { useRef, type ReactNode } from "react";
import {
  BadgeCheck,
  Briefcase,
  GraduationCap,
  Heart,
  Landmark,
  Presentation,
  ShieldCheck,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { motion, useInView, useReducedMotion } from "motion/react";
import { STATS } from "@/components/marketing/content";
import { StatValue } from "@/components/marketing/stat_value";

// The home hero's middle card: what fluxlearn keeps in one record, plus two
// stats with small animated visuals - a bar per grade (K-12) and an avatar
// per role (8). It plays when the card comes into view: straight away on
// desktop (just after the two hero photos, which use delays 0.1 / 0.14) and
// on scroll on phones, where it sits below the fold. Static for readers who
// prefer reduced motion.

const EASE = [0.22, 1, 0.36, 1] as const;
const START = 0.2;

const PROGRAMS = STATS.find((s) => s.value === "K–12")!;
const ROLES = STATS.find((s) => s.label === "Programs in one school")!;

// Kindergarten to grade 12: one bar per grade, rising left to right.
const GRADES = ["K", ...Array.from({ length: 12 }, (_, i) => String(i + 1))];

// The eight school roles that share one sign-in (. tenant roles).
const INDIGO = "bg-indigo text-white dark:text-indigo-deep";
const CYAN = "bg-primary text-primary-foreground";
const YELLOW = "bg-accent text-accent-foreground";
const ROLE_AVATARS: { label: string; icon: LucideIcon; tone: string }[] = [
  { label: "School Admin", icon: ShieldCheck, tone: CYAN },
  { label: "Principal", icon: Landmark, tone: INDIGO },
  { label: "Vice Principal", icon: BadgeCheck, tone: YELLOW },
  { label: "Teacher", icon: Presentation, tone: CYAN },
  { label: "Accountant", icon: Wallet, tone: INDIGO },
  { label: "Student", icon: GraduationCap, tone: YELLOW },
  { label: "Parent", icon: Heart, tone: CYAN },
  { label: "Staff", icon: Briefcase, tone: INDIGO },
];

function Keyword({ children }: { children: ReactNode }) {
  return (
    <span className="text-foreground decoration-primary/45 dark:decoration-ring/55 font-medium underline decoration-2 underline-offset-4">
      {children}
    </span>
  );
}

export function HeroRecordCard() {
  const reduce = useReducedMotion() ?? false;
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "0px 0px -12% 0px" });
  const play = inView || reduce;

  // Fade-and-rise used by the card and its rows, staggered by `delay`.
  // `initial` is the same on the server and in the browser (hydration);
  // reduced motion plays every transition with zero duration instead.
  const appear = (delay: number, y = 14) => ({
    initial: { opacity: 0, y },
    animate: play ? { opacity: 1, y: 0 } : { opacity: 0, y },
    transition: reduce ? { duration: 0 } : { duration: 0.5, delay, ease: EASE },
  });

  return (
    <motion.div
      ref={ref}
      {...appear(START, 18)}
      className="bg-card/85 relative overflow-hidden rounded-3xl border p-5 shadow-lg backdrop-blur-sm sm:p-6"
    >
      {/* Soft brand glows in the corners. */}
      <div
        aria-hidden
        className="bg-primary/20 pointer-events-none absolute -top-20 -right-16 size-44 rounded-full blur-3xl"
      />
      <div
        aria-hidden
        className="bg-accent/25 pointer-events-none absolute -bottom-24 -left-20 size-44 rounded-full blur-3xl"
      />

      <div className="relative">
        <motion.p
          {...appear(START + 0.06, 8)}
          className="border-primary/25 bg-primary/10 text-primary dark:border-ring/30 dark:bg-ring/10 dark:text-ring mx-auto flex w-fit items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold lg:mx-0"
        >
          <span className="relative flex size-2" aria-hidden>
            <span className="bg-primary dark:bg-ring absolute inline-flex size-full animate-ping rounded-full opacity-60 motion-reduce:hidden" />
            <span className="bg-primary dark:bg-ring relative inline-flex size-2 rounded-full" />
          </span>
          One record for the whole school
        </motion.p>

        <motion.p
          {...appear(START + 0.12, 10)}
          className="text-muted-foreground mt-4 text-center text-sm leading-relaxed sm:text-base lg:text-left"
        >
          <Keyword>Classes</Keyword>, <Keyword>live sessions</Keyword>,{" "}
          <Keyword>attendance</Keyword>, and <Keyword>fees</Keyword> stay in one
          record, so teachers teach and families can follow along.
        </motion.p>

        <div className="mt-5 grid grid-cols-2 gap-3">
          {/* K-12 - a bar per grade, growing in one after another. */}
          <motion.div
            {...appear(START + 0.2)}
            className="fluxlearn-lift bg-background/75 flex min-w-0 flex-col rounded-2xl border p-3.5 shadow-xs"
          >
            <div className="flex items-center gap-2.5">
              <span className="bg-primary/12 text-primary dark:bg-ring/15 dark:text-ring grid size-9 shrink-0 place-items-center rounded-xl">
                <Users className="size-[18px]" aria-hidden />
              </span>
              <p className="text-2xl leading-none font-bold tracking-tight">
                {PROGRAMS.value}
              </p>
            </div>
            <p className="text-muted-foreground mt-2 text-xs leading-snug">
              {PROGRAMS.label}
            </p>
            <div className="mt-auto pt-3" aria-hidden>
              <div className="flex h-8 items-end gap-[3px]">
                {GRADES.map((grade, i) => (
                  <motion.span
                    key={grade}
                    title={grade === "K" ? "Kindergarten" : `Grade ${grade}`}
                    className="from-primary/55 to-primary dark:from-ring/45 dark:to-ring flex-1 origin-bottom rounded-sm bg-gradient-to-t"
                    style={{
                      height: `${28 + (i / (GRADES.length - 1)) * 72}%`,
                    }}
                    initial={{ scaleY: 0, opacity: 0 }}
                    animate={
                      play
                        ? { scaleY: 1, opacity: 1 }
                        : { scaleY: 0, opacity: 0 }
                    }
                    transition={
                      reduce
                        ? { duration: 0 }
                        : {
                            duration: 0.45,
                            delay: START + 0.35 + i * 0.045,
                            ease: EASE,
                          }
                    }
                  />
                ))}
              </div>
              <div className="text-muted-foreground mt-1 flex justify-between font-mono text-[10px]">
                <span>K</span>
                <span>12</span>
              </div>
            </div>
          </motion.div>

          {/* 8 roles - the number counts up while the role avatars pop in. */}
          <motion.div
            {...appear(START + 0.28)}
            className="fluxlearn-lift bg-background/75 flex min-w-0 flex-col rounded-2xl border p-3.5 shadow-xs"
          >
            <div className="flex items-center gap-2.5">
              <span className="bg-accent/30 text-accent-foreground dark:text-accent grid size-9 shrink-0 place-items-center rounded-xl">
                <ShieldCheck className="size-[18px]" aria-hidden />
              </span>
              <p className="text-2xl leading-none font-bold tracking-tight">
                <StatValue value={ROLES.value} />
              </p>
            </div>
            <p className="text-muted-foreground mt-2 text-xs leading-snug">
              {ROLES.label}
            </p>
            <ul className="mt-auto flex pt-3" aria-label="School roles">
              {ROLE_AVATARS.map((role, i) => (
                <motion.li
                  key={role.label}
                  title={role.label}
                  className={`ring-background grid size-5 shrink-0 place-items-center rounded-full ring-2 ${i > 0 ? "-ml-2" : ""} ${role.tone}`}
                  initial={{ scale: 0, opacity: 0 }}
                  animate={
                    play ? { scale: 1, opacity: 1 } : { scale: 0, opacity: 0 }
                  }
                  transition={
                    reduce
                      ? { duration: 0 }
                      : {
                          type: "spring",
                          stiffness: 420,
                          damping: 22,
                          delay: START + 0.45 + i * 0.07,
                        }
                  }
                >
                  <role.icon className="size-2.5" aria-hidden />
                  <span className="sr-only">{role.label}</span>
                </motion.li>
              ))}
            </ul>
          </motion.div>
        </div>
      </div>
    </motion.div>
  );
}
