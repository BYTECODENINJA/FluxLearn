"use client";

// Resolves the signed-in student's own record id for the /app/my/* pages.

import { useLinkedStudents } from "@/lib/me_data";
import { DataCard, EmptyState } from "@/components/data/data_card";

export function SelfStudent({
  children,
}: {
  children: (studentId: string) => React.ReactNode;
}) {
  const q = useLinkedStudents();
  const self = q.data?.find((s) => s.relation === "self");
  if (q.isLoading) {
    return (
      <div
        className="bg-card h-64 animate-pulse rounded-2xl border"
        aria-busy="true"
      />
    );
  }
  if (!self) {
    return (
      <DataCard>
        <EmptyState
          title="No student record is linked to your account"
          description="Ask the school office to link your sign-in to your student record."
        />
      </DataCard>
    );
  }
  return <>{children(self._id)}</>;
}
