"use client";

import { useEffect } from "react";
import { useSyncedState } from "@/hooks/use_synced_state";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

// Debounced search box. `value` is the committed query (usually from the URL);
// typing updates the box at once and commits after a short pause.
export function SearchInput({
  value,
  onChange,
  placeholder = "Search",
  label = "Search",
  className,
  delay = 300,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  label?: string;
  className?: string;
  delay?: number;
}) {
  // Follows `value` when it changes from outside (e.g. "Clear filters").
  const [draft, setDraft] = useSyncedState(value, (v) => v);

  useEffect(() => {
    if (draft === value) return;
    const timer = window.setTimeout(() => onChange(draft.trim()), delay);
    return () => window.clearTimeout(timer);
  }, [draft, value, delay, onChange]);

  return (
    <div className={cn("relative w-full sm:max-w-xs", className)}>
      <Search
        aria-hidden
        className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
      />
      <Input
        type="search"
        aria-label={label}
        placeholder={placeholder}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        className="h-10 pr-9 pl-9"
      />
      {draft ? (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => {
            setDraft("");
            onChange("");
          }}
          className="text-muted-foreground hover:text-foreground absolute top-1/2 right-1 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-full"
        >
          <X className="size-4" aria-hidden />
        </button>
      ) : null}
    </div>
  );
}
