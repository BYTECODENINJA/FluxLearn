"use client";

import {
  Children,
  useEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { motion, useInView, useReducedMotion } from "motion/react";
import { useHydrated } from "@/hooks/use_hydrated";
import { LogoArt } from "@/components/brand/logo_mark";
import { cn } from "@/lib/utils";

const EASE = [0.2, 0.8, 0.2, 1] as const;

/** Counts a leading integer up once. Leaves values like "K-12" as written. */
export function StatValue({ value }: { value: string }): ReactElement {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "0px 0px -10% 0px" });
  const match = /^(\d+)(.*)$/u.exec(value);
  const target = match ? Number(match[1]) : null;
  const rest = match?.[2] ?? "";
  // The first render is the same on the server and in the browser
  // (hydration). After hydration, reduced motion shows the final value
  // instead of counting.
  const hydrated = useHydrated();
  const [shown, setShown] = useState(target === null ? value : `0${rest}`);

  useEffect(() => {
    if (target === null || reduce || !inView) return;
    const started = performance.now();
    const duration = 700;
    let frame = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - started) / duration);
      const eased = 1 - (1 - progress) ** 3;
      setShown(`${Math.round(target * eased)}${rest}`);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [inView, reduce, rest, target]);

  return <span ref={ref}>{hydrated && reduce ? value : shown}</span>;
}

/**
 * Fades its children in on mount, one after another. Each direct child is
 * wrapped in its own animated block, so this works with plain elements and
 * client components alike. Spacing matches the auth forms.
 */
export function AuthStagger({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}): ReactElement {
  const reduce = useReducedMotion();
  return (
    <div className={cn("space-y-6", className)}>
      {Children.toArray(children).map((child, index) => (
        <motion.div
          key={index}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={
            reduce
              ? { duration: 0 }
              : { duration: 0.35, delay: index * 0.05, ease: EASE }
          }
        >
          {child}
        </motion.div>
      ))}
    </div>
  );
}

/** Fades a tab panel in each time it becomes active. */
export function AuthTabFade({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}): ReactElement {
  const reduce = useReducedMotion();
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduce ? { duration: 0 } : { duration: 0.25, ease: EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

const HIGHLIGHTS = [
  { value: "12k", label: "Learners in class" },
  { value: "98%", label: "Attendance tracked" },
  { value: "24/7", label: "Access to lessons" },
] as const;

/**
 * Branded panel shown beside the auth forms on large screens. Purely
 * decorative, so it is hidden on small viewports where the form is the only
 * thing that matters.
 */
export function AuthPreview(): ReactElement {
  return (
    <aside
      aria-hidden
      className="relative hidden overflow-hidden bg-[#202124] text-[#f6f5f2] lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16"
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.14]"
        style={{
          backgroundImage:
            "radial-gradient(circle at 1px 1px, #f6f5f2 1px, transparent 0)",
          backgroundSize: "22px 22px",
        }}
      />
      <div className="pointer-events-none absolute -right-24 -bottom-24 size-96 rounded-full bg-[#e53935]/20 blur-3xl" />

      <div className="relative flex items-center gap-3">
        <LogoArt size={40} />
        <span className="text-[15px] leading-none font-bold tracking-tight">
          fluxlearn
        </span>
      </div>

      <div className="relative max-w-md space-y-5">
        <h2 className="text-3xl leading-tight font-semibold tracking-tight xl:text-4xl">
          School operations, beautifully simple.
        </h2>
        <p className="text-sm leading-relaxed text-white/70">
          Classes, live sessions, attendance, grades, and fees - one calm place
          for students, teachers, and families.
        </p>
      </div>

      <dl className="relative grid grid-cols-3 gap-4">
        {HIGHLIGHTS.map((item) => (
          <div key={item.label} className="space-y-1">
            <dt className="text-2xl font-semibold tracking-tight">
              <StatValue value={item.value} />
            </dt>
            <dd className="text-xs text-white/60">{item.label}</dd>
          </div>
        ))}
      </dl>
    </aside>
  );
}
