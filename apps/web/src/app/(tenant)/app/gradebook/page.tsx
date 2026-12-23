"use client";

import { useMemo, useState, type ReactElement } from "react";
import { useSearchParams } from "next/navigation";
import { useSyncedState } from "@/hooks/use_synced_state";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api_client";
import { PageHeader } from "@/components/layout/page_header";
import { DataCard, EmptyState } from "@/components/data/data_card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { SectionSelect } from "@/components/school/section_select";
import { useCan } from "@/components/permissions/can";

interface ExamRow {
  _id: string;
  name: string;
  maxMarks: number;
}
interface SubjectRow {
  _id: string;
  name: string;
  code: string;
}

interface GradeRow {
  studentId: string;
  admissionNumber: string;
  firstName: string;
  lastName: string;
  marksObtained: number | null;
  percentage: number | null;
  letter: string | null;
  remark: string;
}
interface GradesResponse {
  examId: string;
  sectionId: string;
  subjectId: string;
  maxMarks: number;
  rows: GradeRow[];
}

function letterFor(percentage: number): string {
  if (percentage >= 90) return "A+";
  if (percentage >= 80) return "A";
  if (percentage >= 70) return "B";
  if (percentage >= 60) return "C";
  if (percentage >= 50) return "D";
  if (percentage >= 40) return "E";
  return "F";
}

export default function GradebookPage(): ReactElement {
  const qc = useQueryClient();
  // Principals and vice principals read every grid (grade:read:all) but only
  // holders of grade:enter (teachers, school admin) may change marks.
  const canEnter = useCan()("grade:enter");
  const searchParams = useSearchParams();
  const [examId, setExamId] = useState("");
  // ?section= arrives from My classes.
  const [sectionId, setSectionId] = useState(
    () => searchParams.get("section") ?? ""
  );
  const [subjectId, setSubjectId] = useState("");

  const examsQ = useQuery({
    queryKey: ["exams"],
    queryFn: () => api.get<ExamRow[]>("/exams", { query: { pageSize: 100 } }),
  });
  const subjectsQ = useQuery({
    queryKey: ["subjects"],
    queryFn: () =>
      api.get<SubjectRow[]>("/subjects", { query: { pageSize: 100 } }),
  });

  const gridQ = useQuery({
    queryKey: ["grades", examId, sectionId, subjectId],
    queryFn: () =>
      api.get<GradesResponse>("/grades", {
        query: { examId, sectionId, subjectId },
      }),
    enabled: Boolean(examId && sectionId && subjectId),
  });

  // Start from the saved marks; loading another grid resets edits.
  const [marks, setMarks] = useSyncedState(gridQ.data, (data) => {
    const out: Record<string, string> = {};
    for (const row of data?.rows ?? []) {
      if (row.marksObtained !== null)
        out[row.studentId] = String(row.marksObtained);
    }
    return out;
  });
  const [remarks, setRemarks] = useSyncedState(gridQ.data, (data) => {
    const out: Record<string, string> = {};
    for (const row of data?.rows ?? [])
      if (row.remark) out[row.studentId] = row.remark;
    return out;
  });

  const validation = useMemo(() => {
    if (!gridQ.data) return { entries: [], hasInvalid: false };
    const max = gridQ.data.maxMarks;
    const entries: {
      studentId: string;
      marksObtained: number;
      remark: string;
    }[] = [];
    let hasInvalid = false;

    for (const row of gridQ.data.rows) {
      const raw = (marks[row.studentId] ?? "").trim();
      if (raw === "") continue;
      const num = Number(raw);
      if (!Number.isFinite(num) || num < 0 || num > max) {
        hasInvalid = true;
        continue;
      }
      entries.push({
        studentId: row.studentId,
        marksObtained: num,
        remark: (remarks[row.studentId] ?? "").trim(),
      });
    }
    return { entries, hasInvalid };
  }, [gridQ.data, marks, remarks]);

  const save = useMutation({
    mutationFn: () => {
      if (!gridQ.data) throw new Error("No grade grid loaded.");
      if (validation.hasInvalid) {
        throw new Error(`Marks must be between 0 and ${gridQ.data.maxMarks}.`);
      }
      if (validation.entries.length === 0) {
        throw new Error("Enter marks for at least one student before saving.");
      }
      return api.post("/grades", {
        examId,
        sectionId,
        subjectId,
        entries: validation.entries,
      });
    },
    onSuccess: () => {
      toast.success("Grades saved.");
      void qc.invalidateQueries({
        queryKey: ["grades", examId, sectionId, subjectId],
      });
    },
    onError: (err: unknown) =>
      toast.error(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Could not save grades."
      ),
  });

  const exam = useMemo(
    () => (examsQ.data ?? []).find((e) => e._id === examId),
    [examsQ.data, examId]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Gradebook"
        description={
          canEnter
            ? "Enter marks per student for an exam, section, and subject. Percentage and letter grade are computed automatically."
            : "Marks per student for an exam, section, and subject. Percentage and letter grade are computed automatically."
        }
      />

      <DataCard title="Pick exam, section & subject">
        <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Exam" htmlFor="exam">
            <Select
              id="exam"
              value={examId}
              onChange={(e) => setExamId(e.target.value)}
            >
              <option value="">- pick exam -</option>
              {(examsQ.data ?? []).map((e) => (
                <option key={e._id} value={e._id}>
                  {e.name} (/{e.maxMarks})
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Section" htmlFor="section" className="lg:col-span-2">
            <SectionSelect
              id="section"
              value={sectionId}
              onChange={setSectionId}
              widePermission="grade:read:all"
            />
          </Field>
          <Field label="Subject" htmlFor="subject">
            <Select
              id="subject"
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
            >
              <option value="">- pick subject -</option>
              {(subjectsQ.data ?? []).map((s) => (
                <option key={s._id} value={s._id}>
                  {s.code} · {s.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </DataCard>

      {!examId || !sectionId || !subjectId ? (
        <EmptyState title="Pick exam, section, and subject to load the grade grid." />
      ) : gridQ.isLoading ? (
        <DataCard>
          <div className="text-muted-foreground p-5 text-sm">Loading…</div>
        </DataCard>
      ) : gridQ.isError || !gridQ.data ? (
        <DataCard>
          <EmptyState
            title="Could not load the grade grid."
            description="Check your connection or permissions and try again."
            action={
              <Button
                size="sm"
                variant="outline"
                onClick={() => void gridQ.refetch()}
              >
                Try again
              </Button>
            }
          />
        </DataCard>
      ) : gridQ.data.rows.length === 0 ? (
        <EmptyState
          title="No students enrolled in this section for the exam's academic year"
          description="Enroll students from the Students page first."
        />
      ) : (
        <DataCard
          title={`Grades - ${gridQ.data.rows.length} students`}
          description={
            [
              exam ? `Max marks: ${exam.maxMarks}` : null,
              canEnter ? null : "Read only",
            ]
              .filter(Boolean)
              .join(" · ") || undefined
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-muted-foreground text-xs tracking-wider uppercase">
                <tr>
                  <th className="px-5 py-3 text-left font-medium">Student</th>
                  <th className="px-5 py-3 text-left font-medium">Marks</th>
                  <th className="px-5 py-3 text-left font-medium">%</th>
                  <th className="px-5 py-3 text-left font-medium">Grade</th>
                  <th className="px-5 py-3 text-left font-medium">Remark</th>
                </tr>
              </thead>
              <tbody className="divide-border divide-y">
                {gridQ.data.rows.map((row) => {
                  const m = (marks[row.studentId] ?? "").trim();
                  const num = Number(m);
                  const max = gridQ.data.maxMarks;
                  const validMark =
                    m !== "" && Number.isFinite(num) && num >= 0 && num <= max;
                  const outOfRange =
                    m !== "" && (!Number.isFinite(num) || num < 0 || num > max);
                  const pct = !canEnter
                    ? row.percentage
                    : validMark
                      ? Math.round((num / max) * 10000) / 100
                      : null;
                  const letter = !canEnter
                    ? row.letter
                    : pct !== null
                      ? letterFor(pct)
                      : null;
                  const name = `${row.firstName} ${row.lastName}`;
                  return (
                    <tr key={row.studentId}>
                      <td className="px-5 py-2">
                        <div className="font-medium">{name}</div>
                        <div className="text-muted-foreground font-mono text-xs">
                          {row.admissionNumber}
                        </div>
                      </td>
                      <td className="px-5 py-2">
                        {canEnter ? (
                          <Input
                            type="number"
                            min={0}
                            max={max}
                            step="any"
                            value={marks[row.studentId] ?? ""}
                            aria-invalid={outOfRange}
                            aria-label={`Marks for ${name}`}
                            onChange={(e) =>
                              setMarks((p) => ({
                                ...p,
                                [row.studentId]: e.target.value,
                              }))
                            }
                            className={`h-8 w-24 px-2 ${outOfRange ? "border-destructive" : ""}`}
                          />
                        ) : row.marksObtained === null ? (
                          "—"
                        ) : (
                          <>
                            {row.marksObtained}/{max}
                          </>
                        )}
                      </td>
                      <td className="px-5 py-2 tabular-nums">
                        {pct === null ? "—" : `${pct}%`}
                      </td>
                      <td className="px-5 py-2">{letter ?? "—"}</td>
                      <td className="px-5 py-2">
                        {canEnter ? (
                          <Input
                            type="text"
                            value={remarks[row.studentId] ?? ""}
                            maxLength={500}
                            placeholder="Optional"
                            aria-label={`Remark for ${name}`}
                            onChange={(e) =>
                              setRemarks((p) => ({
                                ...p,
                                [row.studentId]: e.target.value,
                              }))
                            }
                            className="h-8 w-full min-w-40 px-2"
                          />
                        ) : row.remark ? (
                          <span className="text-muted-foreground">
                            {row.remark}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {canEnter ? (
            <div className="border-border flex flex-wrap items-center gap-3 border-t p-5">
              {validation.hasInvalid ? (
                <p className="text-destructive text-sm" role="alert">
                  Enter marks between 0 and {gridQ.data.maxMarks}.
                </p>
              ) : null}
              <p className="text-muted-foreground ml-auto text-sm">
                {validation.entries.length} student
                {validation.entries.length === 1 ? "" : "s"} with marks
              </p>
              <Button
                type="button"
                disabled={
                  save.isPending ||
                  validation.hasInvalid ||
                  validation.entries.length === 0
                }
                onClick={() => save.mutate()}
              >
                {save.isPending ? "Saving…" : "Save grades"}
              </Button>
            </div>
          ) : (
            <p className="text-muted-foreground p-5 text-sm">
              Teachers enter these marks; you can view them here.
            </p>
          )}
        </DataCard>
      )}
    </div>
  );
}
