"use client";

import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { usePathname } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { isDemoPage, setDemoMode } from "@/lib/demo/mode";

interface SampleModeValue {
  /** Sample data is showing on this page. */
  on: boolean;
  /** The user switched sample mode on (it may not apply to this page). */
  wanted: boolean;
  /** This page can run on sample data. */
  available: boolean;
  busy: boolean;
  toggle: () => void;
}

const SampleModeContext = createContext<SampleModeValue>({
  on: false,
  wanted: false,
  available: false,
  busy: false,
  toggle: () => undefined,
});

export function SampleModeProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const qc = useQueryClient();
  const pathname = usePathname();
  const [wanted, setWanted] = useState(false);
  const [busy, setBusy] = useState(false);
  // Sample data only applies to pages the demo school fully serves; anywhere
  // else the page shows real data, so no page mixes demo and real records.
  const available = isDemoPage(pathname);
  const on = wanted && available;

  // Re-point the API client (school data ↔ demo school) and drop every cached
  // result whenever the effective mode flips - on toggle, or on navigating
  // between a sample page and a real-data page. Layout effects run before the
  // new page's queries subscribe and fetch, so they see the right mode.
  const applied = useRef(false);
  useLayoutEffect(() => {
    if (applied.current === on) return;
    applied.current = on;
    setDemoMode(on);
    void qc.resetQueries();
  }, [on, qc]);

  // Leaving the dashboard (unmount) always returns to real data.
  useEffect(() => () => setDemoMode(false), []);

  // Switching on seeds a fresh demo school.
  function toggle() {
    if (busy) return;
    const next = !wanted;
    if (next && !available) return;
    setBusy(true);
    void (async () => {
      try {
        if (next) {
          const { resetDemoDb } = await import("@/lib/demo/server");
          resetDemoDb();
        }
        setWanted(next);
      } finally {
        setBusy(false);
      }
    })();
  }

  return (
    <SampleModeContext.Provider value={{ on, wanted, available, busy, toggle }}>
      {children}
    </SampleModeContext.Provider>
  );
}

export function useSampleMode(): SampleModeValue {
  return useContext(SampleModeContext);
}

export function SampleDataButton() {
  const { wanted, available, busy, toggle } = useSampleMode();
  return (
    <button
      type="button"
      onClick={toggle}
      disabled={busy || (!wanted && !available)}
      title={
        !wanted && !available
          ? "Sample data isn't available on this page."
          : undefined
      }
      className="border-border hover:bg-muted inline-flex h-10 items-center rounded-full border px-4 text-sm font-medium transition-colors duration-300 ease-in-out disabled:opacity-60"
    >
      {busy ? "Loading…" : wanted ? "Show real data" : "Load sample"}
    </button>
  );
}
