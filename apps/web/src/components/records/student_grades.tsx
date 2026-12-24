"use client";

import { useQuery } from "@tanstack/react-query";
import { FileDown } from "lucide-react";
import { api } from "@/lib/api_client";
import { apiFileUrl, type ExamResult } from "@/lib/me_data";
import { formatDate } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { DataCard, EmptyState } from "@/components/data/data_card";
import { useSampleMode } from "@/providers/sample_mode";

export function StudentGrades({ studentId }: { studentId: string }) {
  // The demo school has no PDF renderer behind it.
  const sample = useSampleMode();
  const q = useQuery({
    queryKey: [
      "student-record",
      studentId,
      "grades",
      sample.on ? "demo" : "live",
    ],
    queryFn: () =>
      api.get<ExamResult[]>(`/student-records/${studentId}/grades`),
  });

  if (q.isLoading) {
    return (
      <div className="space-y-4" aria-busy="true">
        {[0, 1].map((i) => (
          <div
            key={i}
            className="bg-card h-48 animate-pulse rounded-2xl border"
          />
        ))}
      </div>
    );
  }
  if (q.isError) {
    return (
      <DataCard>
        <EmptyState
          title="Marks could not be loaded."
          action={
            <Button
              size="sm"
              variant="outline"
              onClick={() => void q.refetch()}
            >
              Try again
            </Button>
          }
        />
      </DataCard>
    );
  }
  if (!q.data || q.data.length === 0) {
    return (
      <DataCard>
        <EmptyState
          title="No marks yet"
          description="Marks appear here once teachers enter them for an exam."
        />
      </DataCard>
    );
  }

  return (
    <div className="space-y-4">
      {q.data.map((result) => (
        <DataCard key={result.exam._id}>
          <header className="flex flex-col gap-3 border-b px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold">{result.exam.name}</h2>
              <p className="text-muted-foreground text-xs">
                {formatDate(result.exam.startDate)} –{" "}
                {formatDate(result.exam.endDate)}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-right">
                <span className="block text-lg font-semibold tabular-nums">
                  {result.totals.percentage.toFixed(1)}%
                </span>
                <span className="text-muted-foreground block text-xs">
                  Grade {result.totals.letter} · {result.totals.marksObtained}/
                  {result.totals.maxMarks}
                </span>
              </span>
              {sample.on ? null : (
                <Button asChild size="sm" variant="outline">
                  <a
                    href={apiFileUrl(
                      `/student-records/${studentId}/report-card.pdf?examId=${result.exam._id}`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <FileDown /> Report card
                  </a>
                </Button>
              )}
            </div>
          </header>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-muted-foreground text-left text-xs">
                <tr className="border-b">
                  <th className="px-5 py-2 font-medium">Subject</th>
                  <th className="px-3 py-2 text-right font-medium">Marks</th>
                  <th className="hidden px-3 py-2 text-right font-medium sm:table-cell">
                    %
                  </th>
                  <th className="px-5 py-2 text-right font-medium">Grade</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {result.subjects.map((s) => (
                  <tr key={s.subjectId}>
                    <td className="px-5 py-2.5">
                      <span className="font-medium">{s.subject}</span>
                      {s.remark ? (
                        <span className="text-muted-foreground block text-xs">
                          {s.remark}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {s.marksObtained}
                      <span className="text-muted-foreground">
                        /{s.maxMarks}
                      </span>
                    </td>
                    <td className="hidden px-3 py-2.5 text-right tabular-nums sm:table-cell">
                      {s.percentage.toFixed(1)}
                    </td>
                    <td className="px-5 py-2.5 text-right font-semibold">
                      {s.letter}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </DataCard>
      ))}
    </div>
  );
}
