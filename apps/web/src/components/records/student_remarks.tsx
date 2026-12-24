"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api_client";
import type { RemarkItem } from "@/lib/me_data";
import { formatDate } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { DataCard, EmptyState } from "@/components/data/data_card";
import { StatusPill } from "@/components/records/status_pil";

const VISIBILITY: Record<RemarkItem["visibility"], string> = {
  private: "Staff only",
  parent: "Parents",
  public: "Everyone",
};

export function StudentRemarks({
  studentId,
  showVisibility = false,
}: {
  studentId: string;
  showVisibility?: boolean;
}) {
  const q = useQuery({
    queryKey: ["student-record", studentId, "remarks"],
    queryFn: () =>
      api.get<RemarkItem[]>(`/student-records/${studentId}/remarks`),
  });

  return (
    <DataCard
      title="Remarks"
      description="Notes from teachers and school staff."
    >
      {q.isLoading ? (
        <div className="space-y-3 p-5" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="bg-muted h-12 animate-pulse rounded-lg" />
          ))}
        </div>
      ) : q.isError ? (
        <EmptyState
          title="Remarks could not be loaded."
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
      ) : !q.data || q.data.length === 0 ? (
        <EmptyState title="No remarks yet" />
      ) : (
        <ul className="divide-y">
          {q.data.map((r) => (
            <li key={r._id} className="px-5 py-4">
              <div className="flex flex-wrap items-center gap-2">
                <StatusPill status="pending" label={r.type} />
                {showVisibility ? (
                  <span className="text-muted-foreground text-xs">
                    {VISIBILITY[r.visibility]}
                  </span>
                ) : null}
                <span className="text-muted-foreground ml-auto text-xs">
                  {r.author} · {formatDate(r.createdAt)}
                </span>
              </div>
              <p className="mt-2 text-sm whitespace-pre-line">{r.body}</p>
            </li>
          ))}
        </ul>
      )}
    </DataCard>
  );
}
