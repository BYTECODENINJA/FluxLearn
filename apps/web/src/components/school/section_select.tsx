"use client";

// One section picker for every role. Staff with the school-wide permission
// pick from all sections, grouped by class; teachers pick only from their own
// sections (/me/sections), so the gradebook and remarks never offer a section
// the API would refuse.

import type { Permision } from "@fluxlearn/types/permisions";
import { useMySections } from "@/lib/me_data";
import { useSections } from "@/lib/school_data";
import { useCan } from "@/components/permissions/can";
import { Select } from "@/components/ui/select";

export function SectionSelect({
  id,
  value,
  onChange,
  widePermission,
}: {
  id: string;
  value: string;
  onChange: (sectionId: string) => void;
  /** Holders see every section; everyone else sees their own. */
  widePermission: Permision;
}) {
  const can = useCan();
  const wide = can(widePermission);
  const all = useSections(undefined, wide);
  const mine = useMySections(!wide);

  const options = wide
    ? all.data.map((s) => ({
        _id: s._id,
        className: s.className ?? "Class",
        name: s.name,
      }))
    : (mine.data ?? []).map((s) => ({
        _id: s._id,
        className: s.className ?? "Class",
        name: s.name,
      }));
  const loading = wide ? all.isLoading : mine.isLoading;
  const groups = new Map<string, typeof options>();
  for (const o of options) {
    const list = groups.get(o.className) ?? [];
    list.push(o);
    groups.set(o.className, list);
  }
  const sortedGroups = [...groups.entries()].sort(([a], [b]) =>
    a.localeCompare(b, undefined, { numeric: true })
  );

  return (
    <Select
      id={id}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      disabled={loading}
    >
      <option value="">
        {loading
          ? "Loading sections..."
          : options.length === 0
            ? wide
              ? "No sections yet"
              : "No sections assigned to you"
            : "— pick a section —"}
      </option>
      {sortedGroups.map(([className, list]) => (
        <optgroup key={className} label={className}>
          {list
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((s) => (
              <option key={s._id} value={s._id}>
                {className} · {s.name}
              </option>
            ))}
        </optgroup>
      ))}
    </Select>
  );
}
