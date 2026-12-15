"use client";

import { useEffect } from "react";
import Link from "next/link";
import type { Route } from "next";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

// Shared body for error.tsx boundaries (: clear error with retry).
export function RouteError({
  error,
  reset,
  home,
}: {
  error: Error & { digest?: string };
  reset: () => void;
  home: Route;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div
      role="alert"
      className="bg-card mx-auto flex max-w-lg flex-col items-center gap-4 rounded-2xl border p-8 text-center shadow-sm"
    >
      <span className="bg-destructive/10 text-destructive grid size-12 place-items-center rounded-full">
        <AlertTriangle className="size-6" aria-hidden />
      </span>
      <div className="space-y-1">
        <h1 className="text-lg font-semibold">This page ran into a problem</h1>
        <p className="text-muted-foreground text-sm">
          Nothing was lost. Try again, or go back to the dashboard.
          {error.digest ? (
            <span className="mt-1 block font-mono text-xs">
              Reference: {error.digest}
            </span>
          ) : null}
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={reset}>
          <RotateCcw /> Try again
        </Button>
        <Button asChild variant="outline">
          <Link href={home}>Dashboard</Link>
        </Button>
      </div>
    </div>
  );
}

export function RouteLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading">
      <div className="space-y-2">
        <div className="bg-muted h-7 w-48 animate-pulse rounded" />
        <div className="bg-muted h-4 w-72 max-w-full animate-pulse rounded" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="bg-card h-24 animate-pulse rounded-2xl border"
          />
        ))}
      </div>
      <div className="bg-card h-72 animate-pulse rounded-2xl border" />
    </div>
  );
}
