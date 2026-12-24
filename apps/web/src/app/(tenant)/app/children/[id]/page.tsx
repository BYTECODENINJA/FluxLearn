"use client";

import Link from "next/link";
import { use } from "react";
import { ChevronLeft } from "lucide-react";
import { ApiError } from "@/lib/api_client";
import { useStudentRecord } from "@/lib/me_data";
import { DataCard, EmptyState } from "@/components/data/data_card";
import { Button } from "@/components/ui/button";
import { CheckoutNotice } from "@/components/records/checkout_notice";
import { StudentRecordTabs } from "@/components/records/student_record_tabs";
import { ServicesCard } from "@/components/records/services_card";
import { type Route } from "next";

export default function ChildPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const q = useStudentRecord(id);
  const s = q.data?.student;
  const notFound =
    q.error instanceof ApiError &&
    (q.error.status === 404 || q.error.status === 403);

  return (
    <div className="space-y-6">
      <CheckoutNotice />
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href={"/app/children" as Route}>
          <ChevronLeft /> My children
        </Link>
      </Button>
      {q.isLoading ? (
        <div
          className="bg-card h-24 animate-pulse rounded-2xl border"
          aria-busy="true"
        />
      ) : notFound ? (
        <DataCard>
          <EmptyState
            title="This child isn't linked to your account"
            description="If this is your child, ask the school office to link them to your parent record."
          />
        </DataCard>
      ) : q.isError || !q.data || !s ? (
        <DataCard>
          <EmptyState
            title="This record could not be loaded."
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
      ) : (
        <>
          <div className="flex items-center gap-4">
            <span className="bg-primary/10 text-primary grid size-14 shrink-0 place-items-center rounded-full text-lg font-semibold">
              {s.firstName[0]}
              {s.lastName[0]}
            </span>
            <div>
              <h1 className="text-2xl font-semibold tracking-tight">
                {s.firstName} {s.lastName}
              </h1>
              <p className="text-muted-foreground text-sm">
                {q.data.placement
                  ? `${q.data.placement.className ?? ""} · Section ${q.data.placement.sectionName ?? ""}${q.data.placement.rollNumber ? ` · Roll ${q.data.placement.rollNumber}` : ""}`
                  : "Not placed in a class"}{" "}
                · Admission {s.admissionNumber}
              </p>
            </div>
          </div>
          <StudentRecordTabs studentId={s._id} access={q.data.access} />
          <ServicesCard studentId={s._id} />
        </>
      )}
    </div>
  );
}
