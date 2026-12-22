"use client";

import { useId, useMemo, useState } from "react";
import { Check } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export interface CheckOption {
  value: string;
  label: string;
  hint?: string;
}

// Multi-select as a list of checkboxes — subjects a teacher covers, children a
// parent is linked to. A filter box appears once the list is long.
export function CheckList({
  id,
  options,
  value,
  onChange,
  emptyText = "Nothing to choose from yet.",
  filterPlaceholder = "Filter",
  className,
}: {
  id?: string;
  options: CheckOption[];
  value: string[];
  onChange: (value: string[]) => void;
  emptyText?: string;
  filterPlaceholder?: string;
  className?: string;
}) {
  const autoId = useId();
  const baseId = id ?? autoId;
  const [filter, setFilter] = useState("");
  const selected = useMemo(() => new Set(value), [value]);
  const shown = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) || o.hint?.toLowerCase().includes(q)
    );
  }, [filter, options]);

  if (options.length === 0) {
    return (
      <p className="text-muted-foreground rounded-md border px-3 py-3 text-sm">
        {emptyText}
      </p>
    );
  }

  const toggle = (v: string) => {
    const next = new Set(selected);
    if (next.has(v)) next.delete(v);
    else next.add(v);
    onChange(options.map((o) => o.value).filter((o) => next.has(o)));
  };

  return (
    <div className={cn("rounded-md border", className)}>
      {options.length > 8 ? (
        <div className="border-b p-2">
          <Input
            type="search"
            aria-label={filterPlaceholder}
            placeholder={filterPlaceholder}
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="h-9"
          />
        </div>
      ) : null}
      <ul className="max-h-56 overflow-y-auto p-1" id={baseId}>
        {shown.map((o) => {
          const checked = selected.has(o.value);
          const optionId = `${baseId}-${o.value}`;
          return (
            <li key={o.value}>
              <label
                htmlFor={optionId}
                className="hover:bg-muted flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 text-sm"
              >
                <input
                  id={optionId}
                  type="checkbox"
                  className="peer sr-only"
                  checked={checked}
                  onChange={() => toggle(o.value)}
                />
                <span
                  aria-hidden
                  className={cn(
                    "peer-focus-visible:ring-ring grid size-5 shrink-0 place-items-center rounded border peer-focus-visible:ring-2",
                    checked
                      ? "bg-primary border-primary text-primary-foreground"
                      : "bg-background"
                  )}
                >
                  {checked ? <Check className="size-3.5" /> : null}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{o.label}</span>
                  {o.hint ? (
                    <span className="text-muted-foreground block truncate text-xs">
                      {o.hint}
                    </span>
                  ) : null}
                </span>
              </label>
            </li>
          );
        })}
        {shown.length === 0 ? (
          <li className="text-muted-foreground px-2 py-3 text-sm">
            No matches.
          </li>
        ) : null}
      </ul>
      <p className="text-muted-foreground border-t px-3 py-1.5 text-xs">
        {value.length} selected
      </p>
    </div>
  );
}
