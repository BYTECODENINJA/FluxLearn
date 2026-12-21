"use client";

import { useCallback, useMemo } from "react";
import type { Route } from "next";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

// List filters, search and page live in the URL so a filtered view can be
// bookmarked, shared, and survives a reload or back/forward.
export function useListParams<K extends string>(keys: readonly K[]) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const serialized = params.toString();

  // `keys` is a fresh array per render at some call sites; key the memo on its contents.
  const keyList = keys.join(",");
  const values = useMemo(() => {
    const current = new URLSearchParams(serialized);
    return Object.fromEntries(
      keyList
        .split(",")
        .filter(Boolean)
        .map((k) => [k, current.get(k) ?? ""])
    ) as Record<K, string>;
  }, [serialized, keyList]);

  const page = Math.max(
    1,
    Number(new URLSearchParams(serialized).get("page") ?? "1") || 1
  );

  const set = useCallback(
    (patch: Partial<Record<K | "page", string | number>>) => {
      const next = new URLSearchParams(serialized);
      for (const [key, raw] of Object.entries(patch) as [
        string,
        string | number | undefined,
      ][]) {
        const value = raw === undefined ? "" : String(raw);
        if (value === "" || (key === "page" && value === "1")) next.delete(key);
        else next.set(key, value);
      }
      // Changing a filter or the search starts again from page 1.
      if (!("page" in patch)) next.delete("page");
      const qs = next.toString();
      router.replace((qs ? `${pathname}?${qs}` : pathname) as Route, {
        scroll: false,
      });
    },
    [serialized, pathname, router]
  );

  const setPage = useCallback(
    (p: number) => set({ page: p } as Partial<Record<K | "page", number>>),
    [set]
  );

  return { values, page, set, setPage };
}
