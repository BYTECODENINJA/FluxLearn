"use client";

import { RouteError } from "@/components/layout/route_error";

export default function SegmentError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <RouteError error={error} reset={reset} home="/platform" />;
}
