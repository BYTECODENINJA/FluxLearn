"use client";

import Link from "next/link";
import type { Route } from "next";
import { ArrowRight } from "lucide-react";
import { useLinkedStudents } from "@/lib/me_data";
import { PageHeader } from "@/components/layout/page_header";
import { DataCard, EmptyState } from "@/components/data/data_card";
import { Button } from "@/components/ui/button";

export default function ChildrenPage() {
  const q = useLinkedStudents();
  const children = (q.data ?? []).filter((s) => s.relation === "child");
  return (
    <div className="space-y-6">
      <PageHeader
        title="My children"
        description="Attendance, grades, remarks and fees for each child."
      />
      {q.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2" aria-busy="true">
          {[0, 1].map((i) => (
            <div
              key={i}
              className="bg-card h-24 animate-pulse rounded-2xl border"
            />
          ))}
        </div>
      ) : q.isError ? (
        <DataCard>
          <EmptyState
            title="Your children could not be loaded."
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
      ) : children.length === 0 ? (
        <DataCard>
          <EmptyState
            title="No children linked yet"
            description="The school office links each child to your parent record."
          />
        </DataCard>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {children.map((c) => (
            <li key={c._id}>
              <Link
                href={`/app/children/${c._id}` as Route}
                className="bg-card hover:border-primary/40 flex items-center gap-4 rounded-2xl border p-5 shadow-sm transition-colors"
              >
                <span className="bg-primary/10 text-primary grid size-12 shrink-0 place-items-center rounded-full font-semibold">
                  {c.firstName[0]}
                  {c.lastName[0]}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{c.name}</span>
                  <span className="text-muted-foreground text-sm">
                    {c.placement
                      ? `${c.placement.className ?? ""} · Section ${c.placement.sectionName ?? ""}`
                      : "Not placed in a class"}{" "}
                    · {c.admissionNumber}
                  </span>
                </span>
                <ArrowRight
                  className="text-muted-foreground size-4"
                  aria-hidden
                />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
