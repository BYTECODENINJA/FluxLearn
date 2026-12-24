"use client";

import Link from "next/link";
import { use } from "react";
import type { Route } from "next";
import { useQuery } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/api_client";
import { useStudentRecord } from "@/lib/me_data";
import { formatDate } from "@/lib/format";
import { DataCard } from "@/components/data/data_card";
import {
  BackLink,
  DetailList,
  LoadState,
  ProfileHeader,
  initialsOf,
} from "@/components/records/profile_parts";
import { StudentRecordTabs } from "@/components/records/student_record_tabs";
import { CheckoutNotice } from "@/components/records/checkout_notice";
import { ServicesCard } from "@/components/records/services_card";

interface StudentDetail {
  _id: string;
  admissionNumber: string;
  firstName: string;
  lastName: string;
  gender: string;
  phone?: string | null;
  dateOfBirth?: string | null;
  address?: string | null;
  createdAt: string;
}

export default function StudentProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const detail = useQuery({
    queryKey: ["student", id],
    queryFn: () => api.get<StudentDetail>(`/students/${id}`),
    retry: false,
  });
  const record = useStudentRecord(id);
  const s = detail.data;
  const r = record.data;
  const notFound =
    detail.error instanceof ApiError && detail.error.status === 404;

  return (
    <div className="space-y-6">
      <CheckoutNotice />
      <BackLink href="/app/students" label="Students" />
      {!s || !r ? (
        <LoadState
          isLoading={detail.isLoading || record.isLoading}
          isError={detail.isError || record.isError}
          notFound={notFound}
          what="student"
          onRetry={() => {
            void detail.refetch();
            void record.refetch();
          }}
        />
      ) : (
        <>
          <ProfileHeader
            initials={initialsOf(s.firstName, s.lastName)}
            title={`${s.firstName} ${s.lastName}`}
            subtitle={
              <>
                {r.placement
                  ? `${r.placement.className ?? ""} · Section ${r.placement.sectionName ?? ""}${r.placement.rollNumber ? ` · Roll ${r.placement.rollNumber}` : ""}`
                  : "Not placed in a class"}{" "}
                · <span className="font-mono">{s.admissionNumber}</span>
              </>
            }
          />
          <div className="grid gap-6 xl:grid-cols-3">
            <div className="space-y-6 xl:col-span-1">
              <DataCard title="Details">
                <DetailList
                  rows={[
                    [
                      "Gender",
                      <span key="g" className="capitalize">
                        {s.gender}
                      </span>,
                    ],
                    [
                      "Date of birth",
                      s.dateOfBirth ? formatDate(s.dateOfBirth) : null,
                    ],
                    ["Phone", s.phone ?? null],
                    ["Address", s.address ?? null],
                    ["Added", formatDate(s.createdAt)],
                  ]}
                />
              </DataCard>
              <DataCard title="Parents & guardians">
                {r.parents.length === 0 ? (
                  <p className="text-muted-foreground p-5 text-sm">
                    No parent linked yet.
                  </p>
                ) : (
                  <ul className="divide-y">
                    {r.parents.map((p) => (
                      <li
                        key={p._id}
                        className="flex items-center justify-between px-5 py-3 text-sm"
                      >
                        <Link
                          href={`/app/parents/${p._id}` as Route}
                          className="font-medium underline-offset-4 hover:underline"
                        >
                          {p.name}
                        </Link>
                        <span className="text-muted-foreground capitalize">
                          {p.relation}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </DataCard>
              <ServicesCard studentId={id} />
            </div>
            <div className="xl:col-span-2">
              <StudentRecordTabs studentId={id} access={r.access} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
