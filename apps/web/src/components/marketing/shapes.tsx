import { cn } from "@/lib/utils";

export function Squiggle({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 180 40" className={cn("h-8 w-36", className)} aria-hidden>
      <path
        d="M4 26c16-18 28-18 40-4s24 18 40 4 24-18 40-4 24 18 40 4"
        fill="none"
        stroke="currentColor"
        strokeWidth="5"
        strokeLinecap="round"
      />
    </svg>
  );
}
