"use client";

import dynamic from "next/dynamic";
import { useReducedMotion } from "motion/react";

const HeroScene = dynamic(
  () => import("./hero_scene").then((mod) => mod.HeroScene),
  {
    ssr: false,
  }
);

/** Pointer-reactive 3D book. Hidden when the visitor asks for less motion. */
export function HeroOrnament() {
  const reduce = useReducedMotion();
  if (reduce) return null;
  return (
    <div
      className="absolute top-3 right-3 z-20 h-32 w-32 cursor-grab sm:h-40 sm:w-40"
      aria-hidden
    >
      <HeroScene />
    </div>
  );
}
