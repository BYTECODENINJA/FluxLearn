"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import Link from "next/link";
import type { Route } from "next";
import { api } from "@/lib/api_client";
import { CheckList } from "@/components/forms/check_list";
import { SearchInput } from "@/components/data/search_input";
import { Button } from "@/components/ui/button";
import { errorMessage, fullName } from "@/lib/form";
import type { StudentRow } from "@/lib/school_data";

const REFRESH = [
  "students",
  "sections",
  "classes",
  "attendance-summary",
  "dashboard-summary",
];

// Pick students who have no class yet in this academic year and enroll them
// into one section in a single step.
export function EnrollStudents({
  sectionId,
  sectionLabel,
  academicYearId,
  seatsLeft,
  onDone,
}: {
  sectionId: string;
  sectionLabel: string;
  academicYearId: string;
  /** null = no capacity limit. */
  seatsLeft: number | null;
  onDone: () => void;
}) {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<string[]>([]);

  const students = useQuery({
    queryKey: ["students", "enroll-picker", q],
    queryFn: () =>
      api.get<StudentRow[]>("/students", {
        query: { pageSize: 100, q: q || undefined },
      }),
  });
  const available = useMemo(
    () =>
      (students.data ?? []).filter(
        (s) => !s.enrollment || s.enrollment.academicYearId !== academicYearId
      ),
    [students.data, academicYearId]
  );

  const mutation = useMutation({
    // One at a time: the server checks section capacity per request, and
    // parallel requests could all see the same free seat.
    mutationFn: async (ids: string[]) => {
      let ok = 0;
      const failed: unknown[] = [];
      for (const studentId of ids) {
        try {
          await api.post("/enrollments", {
            studentId,
            academicYearId,
            sectionId,
          });
          ok++;
        } catch (err) {
          failed.push(err);
        }
      }
      return { ok, failed };
    },
    onSuccess: ({ ok, failed }) => {
      for (const key of REFRESH) void qc.invalidateQueries({ queryKey: [key] });
      if (ok > 0)
        toast.success(
          `Enrolled ${ok} student${ok === 1 ? "" : "s"} in ${sectionLabel}.`
        );
      if (failed.length > 0) {
        toast.error(
          `${failed.length} could not be enrolled: ${errorMessage(failed[0], "unknown error")}`
        );
      }
      if (failed.length === 0) onDone();
      else setPicked([]);
    },
  });

  const overCapacity = seatsLeft !== null && picked.length > seatsLeft;

  return (
    <div className="space-y-4">
      <SearchInput
        value={q}
        onChange={setQ}
        placeholder="Search name or admission no."
        label="Search students"
        className="sm:max-w-none"
      />
      {students.isLoading ? (
        <p className="text-muted-foreground text-sm">Loading students...</p>
      ) : (
        <CheckList
          options={available.map((s) => ({
            value: s._id,
            label: fullName(s),
            hint: s.enrollment
              ? `${s.admissionNumber} · was in ${s.enrollment.className ?? "another class"}`
              : s.admissionNumber,
          }))}
          value={picked}
          onChange={setPicked}
          emptyText={
            q
              ? "No unassigned students match this search."
              : "Every student already has a class this year."
          }
        />
      )}
      <p className="text-muted-foreground text-xs">
        Only students without a class this year are listed. To move a student
        between sections, use &quot;Move&quot; in the roster. New student?{" "}
        <Link
          href={"/app/students" as Route}
          className="text-foreground underline-offset-4 hover:underline"
        >
          Add them on the Students page
        </Link>
        .
      </p>
      {overCapacity ? (
        <p className="text-destructive text-sm" role="alert">
          Only {seatsLeft} seat{seatsLeft === 1 ? "" : "s"} left in{" "}
          {sectionLabel}.
        </p>
      ) : null}
      <Button
        type="button"
        disabled={picked.length === 0 || overCapacity || mutation.isPending}
        onClick={() => mutation.mutate(picked)}
        aria-busy={mutation.isPending}
      >
        {mutation.isPending
          ? "Enrolling..."
          : picked.length === 0
            ? "Enroll students"
            : `Enroll ${picked.length} student${picked.length === 1 ? "" : "s"}`}
      </Button>
    </div>
  );
}
