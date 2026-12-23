"use client";

import { useMemo, useState } from "react";
import { useQuery, useQueries } from "@tanstack/react-query";
import { X } from "lucide-react";
import { api } from "@/lib/api_client";
import { CheckList } from "@/components/forms/check_list";
import { SearchInput } from "@/components/data/search_input";
import { fullName } from "@/lib/form";
import type { StudentRow } from "@/lib/school_data";

interface Labeled {
  _id: string;
  label: string;
  hint: string;
}

// Choose students by searching the server (works for schools with far more
// students than fit in one page). Picked students stay listed as chips.
export function StudentPicker({
  value,
  onChange,
  known = [],
}: {
  value: string[];
  onChange: (ids: string[]) => void;
  /** Labels already on hand (e.g. a parent's linked children). */
  known?: Labeled[];
}) {
  const [q, setQ] = useState("");
  // Labels of picked students, remembered when they are picked so a chip keeps
  // its name after the search moves on.
  const [remembered, setRemembered] = useState<Map<string, Labeled>>(
    () => new Map(known.map((k) => [k._id, k]))
  );

  const results = useQuery({
    queryKey: ["students", "picker", q],
    queryFn: () =>
      api.get<StudentRow[]>("/students", {
        query: { pageSize: 30, q: q || undefined },
      }),
  });
  const fromResults = useMemo(
    () =>
      new Map(
        (results.data ?? []).map((s): [string, Labeled] => [
          s._id,
          { _id: s._id, label: fullName(s), hint: s.admissionNumber },
        ])
      ),
    [results.data]
  );

  // Fetch names for picked ids we have never seen (rare: deep-linked edits).
  const missing = value.filter(
    (id) => !remembered.has(id) && !fromResults.has(id)
  );
  const lookups = useQueries({
    queries: missing.map((id) => ({
      queryKey: ["student", id],
      queryFn: () => api.get<StudentRow>(`/students/${id}`),
    })),
  });
  const labelOf = (id: string): string | undefined => {
    const hit = remembered.get(id) ?? fromResults.get(id);
    if (hit) return hit.label;
    const looked = lookups.find((l) => l.data?._id === id)?.data;
    return looked ? fullName(looked) : undefined;
  };

  const options = useMemo(
    () =>
      (results.data ?? []).map((s) => ({
        value: s._id,
        label: fullName(s),
        hint: [s.admissionNumber, s.enrollment?.className]
          .filter(Boolean)
          .join(" · "),
      })),
    [results.data]
  );

  // CheckList only reports the options it shows; keep picks outside the
  // current search results.
  const shownIds = new Set(options.map((o) => o.value));
  const hiddenPicks = value.filter((id) => !shownIds.has(id));

  return (
    <div className="space-y-2">
      {value.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5" aria-label="Selected students">
          {value.map((id) => {
            const label = labelOf(id);
            return (
              <li
                key={id}
                className="bg-muted inline-flex items-center gap-1 rounded-full py-1 pr-1 pl-3 text-xs"
              >
                {label ?? "Loading..."}
                <button
                  type="button"
                  aria-label={`Remove ${label ?? "student"}`}
                  onClick={() => onChange(value.filter((v) => v !== id))}
                  className="hover:bg-background inline-flex size-6 items-center justify-center rounded-full"
                >
                  <X className="size-3" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      <SearchInput
        value={q}
        onChange={setQ}
        placeholder="Search students"
        label="Search students"
        className="sm:max-w-none"
      />
      {results.isLoading ? (
        <p className="text-muted-foreground text-sm">Loading students...</p>
      ) : (
        <CheckList
          options={options}
          value={value.filter((id) => shownIds.has(id))}
          onChange={(picked) => {
            const added = picked.filter((id) => !value.includes(id));
            if (added.length > 0) {
              setRemembered((prev) => {
                const next = new Map(prev);
                for (const id of added) {
                  const hit = fromResults.get(id);
                  if (hit) next.set(id, hit);
                }
                return next;
              });
            }
            onChange([...hiddenPicks, ...picked]);
          }}
          emptyText={q ? "No students match this search." : "No students yet."}
        />
      )}
    </div>
  );
}
