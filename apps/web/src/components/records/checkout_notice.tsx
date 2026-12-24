"use client";

import { useEffect, useRef } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import type { Route } from "next";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

/** Shows the Stripe return result once, then drops ?checkout= from the URL. */
export function CheckoutNotice() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const qc = useQueryClient();
  const shown = useRef(false);
  const result = params.get("checkout");

  useEffect(() => {
    if (!result || shown.current) return;
    shown.current = true;
    if (result === "success") {
      toast.success(
        "Payment received. The receipt appears here once Stripe confirms it."
      );
      void qc.invalidateQueries({ queryKey: ["student-record"] });
    } else if (result === "cancel") {
      toast("Payment cancelled. Nothing was charged.");
    }
    const next = new URLSearchParams(params.toString());
    next.delete("checkout");
    const qs = next.toString();
    router.replace((qs ? `${pathname}?${qs}` : pathname) as Route, {
      scroll: false,
    });
  }, [result, params, pathname, router, qc]);

  return null;
}
