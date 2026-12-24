"use client";

// Pick one student, teacher or staff member by searching their name or
// number. Used to issue library books and assign buses and beds.

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, Search } from "lucide-react";
import { api } from "@/lib/api_client";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type PersonKind = "student" | "teacher" | "staff";
export interface PickedPerson {
  _id: string;
  name: string;
  detail: string;
}

interface Row {
  _id: string;
  firstName: string;
  lastName: string;
  admissionNumber?: string;
  employeeId?: string;
  enrollment?: { className: string | null; sectionName: string | null } | null;
}

const PATH: Record<PersonKind, string> = {
  student: "/students",
  teacher: "/teachers",
  staff: "/staff",
};

export function PersonSearch({
  id,
  kind,
  value,
  onChange,
}: {
  id: string;
  kind: PersonKind;
  value: PickedPerson | null;
  onChange: (p: PickedPerson | null) => void;
}) {
  const [q, setQ] = useState("");
  const results = useQuery({
    queryKey: [kind, "search", q],
    queryFn: () =>
      api.get<Row[]>(PATH[kind], { query: { q: q || undefined, pageSize: 8 } }),
    enabled: q.trim().length >= 2,
  });
  const rows = (results.data ?? []).map((r) => ({
    _id: r._id,
    name: `${r.firstName} ${r.lastName}`,
    detail:
      kind === "student"
        ? [
            r.admissionNumber,
            r.enrollment
              ? `${r.enrollment.className ?? ""} · ${r.enrollment.sectionName ?? ""}`
              : null,
          ]
            .filter(Boolean)
            .join(" · ")
        : (r.employeeId ?? ""),
  }));

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search
          className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
          aria-hidden
        />
        <Input
          id={id}
          className="pl-9"
          placeholder={`Search ${kind === "staff" ? "staff" : `${kind}s`} by name or number`}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          autoComplete="off"
        />
      </div>
      {value ? (
        <p className="bg-primary/10 flex items-center justify-between gap-2 rounded-md px-3 py-2 text-sm">
          <span>
            <span className="font-medium">{value.name}</span>
            {value.detail ? (
              <span className="text-muted-foreground"> · {value.detail}</span>
            ) : null}
          </span>
          <button
            type="button"
            className="text-muted-foreground hover:text-foreground text-xs underline"
            onClick={() => onChange(null)}
          >
            Change
          </button>
        </p>
      ) : null}
      {q.trim().length >= 2 && !value ? (
        <ul
          className="max-h-56 divide-y overflow-y-auto rounded-md border"
          role="listbox"
          aria-label="Search results"
        >
          {results.isLoading ? (
            <li className="text-muted-foreground px-3 py-2 text-sm">
              Searching…
            </li>
          ) : rows.length === 0 ? (
            <li className="text-muted-foreground px-3 py-2 text-sm">
              No matches.
            </li>
          ) : (
            rows.map((r) => (
              <li key={r._id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={false}
                  className={cn(
                    "hover:bg-muted flex min-h-11 w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm"
                  )}
                  onClick={() => {
                    onChange(r);
                    setQ("");
                  }}
                >
                  <span>
                    <span className="font-medium">{r.name}</span>
                    {r.detail ? (
                      <span className="text-muted-foreground block text-xs">
                        {r.detail}
                      </span>
                    ) : null}
                  </span>
                  <Check
                    className="text-muted-foreground size-4 opacity-0"
                    aria-hidden
                  />
                </button>
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  );
}
