"use client";

import { useEffect, useRef, useState } from "react";
import { useInView, useReducedMotion } from "motion/react";
import { useHydrated } from "@/hooks/use_hydrated";

/** Counts a leading integer up once. Leaves values like "K-12" as written. */
export function StatValue({ value }: { value: string }) {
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
