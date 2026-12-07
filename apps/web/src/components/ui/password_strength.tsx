"use client";

import * as React from "react";
import { Check, Circle } from "lucide-react";
import {
  PASSWORD_MIN_LENGTH,
  PASSWORD_MAX_LENGTH,
  passwordRules,
} from "@fluxlearn/validation/common";
import { cn } from "@/lib/utils";

interface PasswordStrengthProps {
  /** The current password value. */
  value: string;
  /** Hide entirely until the user has typed at least one character. */
  hideWhenEmpty?: boolean;
  className?: string;
}

interface Score {
  passed: number;
  total: number;
  label: "Too short" | "Weak" | "Fair" | "Good" | "Strong";
  /** Tailwind token class for the fill. */
  toneClass: string;
}

function score(value: string): Score {
  const passed = passwordRules.filter((r) => r.test(value)).length;
  const total = passwordRules.length;

  if (value.length === 0) {
    return { passed: 0, total, label: "Too short", toneClass: "bg-muted" };
  }
  if (passed <= 1)
    return { passed, total, label: "Too short", toneClass: "bg-destructive" };
  if (passed === 2)
    return { passed, total, label: "Weak", toneClass: "bg-destructive/80" };
  if (passed === 3)
    return { passed, total, label: "Fair", toneClass: "bg-warning" };
  if (passed === 4)
    return { passed, total, label: "Good", toneClass: "bg-primary" };
  return { passed, total, label: "Strong", toneClass: "bg-success" };
}

export function PasswordStrength({
  value,
  hideWhenEmpty = true,
  className,
}: PasswordStrengthProps) {
  if (hideWhenEmpty && value.length === 0) return null;

  const s = score(value);
  const percent = (s.passed / s.total) * 100;
  const lengthCapped = Math.min(value.length, PASSWORD_MAX_LENGTH);

  return (
    <div className={cn("space-y-2", className)} aria-live="polite">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-muted-foreground">
          Strength:{" "}
          <span className="text-foreground font-medium">{s.label}</span>
        </span>
        <span className="text-muted-foreground font-mono tabular-nums">
          {lengthCapped}/{PASSWORD_MIN_LENGTH}+
        </span>
      </div>

      <div
        className="bg-muted h-1.5 w-full overflow-hidden rounded-full"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={passwordRules.length}
        aria-valuenow={s.passed}
        aria-valuetext={s.label}
      >
        <div
          className={cn(
            "h-full rounded-full transition-[width,background-color] duration-200",
            s.toneClass
          )}
          style={{ width: `${percent}%` }}
        />
      </div>

      <ul className="grid gap-1.5 text-xs sm:grid-cols-2" role="list">
        {passwordRules.map((rule) => {
          const ok = rule.test(value);
          return (
            <li
              key={rule.id}
              className={cn(
                "flex items-center gap-1.5 transition-colors",
                ok ? "text-success" : "text-muted-foreground"
              )}
            >
              {ok ? (
                <Check aria-hidden className="size-3.5 shrink-0" />
              ) : (
                <Circle aria-hidden className="size-3.5 shrink-0" />
              )}
              <span>{rule.label}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
