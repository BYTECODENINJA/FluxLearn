"use client";

import Link from "next/link";
import type { Route } from "next";
import { ClipboardCheck, MessageSquare, TrendingUp, Users } from "lucide-react";
import { useMySections } from "@/lib/me_data";
import { PageHeader } from "@/components/layout/page_header";
import { DataCard, EmptyState } from "@/components/data/data_card";
import { StatusPill } from "@/components/records/status_pil";
import { Button } from "@/components/ui/button";
import { Can } from "@/components/permissions/can";

export default function MyClassesPage() {
  const q = useMySections();
  return (
    <div className="space-y-6">
      <PageHeader
        title="My classes"
        description="Sections you teach or lead as class teacher."
      />
      {q.isLoading ? (
        <div
          className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
          aria-busy="true"
        >
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="bg-card h-40 animate-pulse rounded-2xl border"
            />
          ))}
        </div>
      ) : q.isError ? (
        <DataCard>
          <EmptyState
            title="Your sections could not be loaded."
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
      ) : !q.data || q.data.length === 0 ? (
        <DataCard>
          <EmptyState
            title="No sections yet"
            description="The school admin assigns teachers to sections, or makes them class teacher of a class."
          />
        </DataCard>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {q.data.map((s) => (
            <li key={s._id}>
              <DataCard className="h-full">
                <div className="flex items-start justify-between gap-3 px-5 pt-5">
                  <div>
                    <p className="text-muted-foreground text-xs">
                      {s.className ?? "Class"}
                    </p>
                    <h2 className="text-lg font-semibold">Section {s.name}</h2>
                  </div>
                  {s.markedToday ? (
                    <StatusPill status="present" label="Marked today" />
                  ) : (
                    <StatusPill status="late" label="Not marked" />
                  )}
                </div>
                <p className="text-muted-foreground inline-flex items-center gap-1.5 px-5 pt-2 text-sm">
                  <Users className="size-4" aria-hidden /> {s.enrolledCount} of{" "}
                  {s.capacity} seats
                  {s.teacher ? ` · ${s.teacher.name}` : ""}
                </p>
                <div className="mt-auto flex flex-wrap gap-2 p-5">
                  <Button asChild size="sm">
                    <Link href={`/app/attendance?section=${s._id}` as Route}>
                      <ClipboardCheck /> Register
                    </Link>
                  </Button>
                  <Can permission="grade:enter">
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/app/gradebook?section=${s._id}` as Route}>
                        <TrendingUp /> Marks
                      </Link>
                    </Button>
                  </Can>
                  <Can permission="remark:create">
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/app/remarks?section=${s._id}` as Route}>
                        <MessageSquare /> Remarks
                      </Link>
                    </Button>
                  </Can>
                </div>
              </DataCard>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
