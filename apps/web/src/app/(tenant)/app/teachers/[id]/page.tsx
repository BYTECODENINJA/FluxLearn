"use client";

import Link from "next/link";
import { use } from "react";
import type { Route } from "next";
import { useQuery } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/api_client";
import { formatDate } from "@/lib/format";
import type { SectionRow } from "@/lib/school_data";
import { DataCard } from "@/components/data/data_card";
import {
  BackLink,
  LoadState,
  ProfileHeader,
  initialsOf,
} from "@/components/records/profile_parts";
import {
  EmployeeBody,
  type EmployeeRecords,
} from "@/components/records/employee_profile";

interface TeacherDetail {
  _id: string;
  employeeId: string;
  firstName: string;
  lastName: string;
  qualification: string;
  phone?: string | null;
  dateOfBirth?: string | null;
  address?: string | null;
  joinedAt?: string | null;
}

interface Overview extends EmployeeRecords {
  sections: SectionRow[];
  homeroomClasses: { _id: string; name: string }[];
  subjects: { _id: string; name: string; code: string }[];
}

export default function TeacherProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const detail = useQuery({
    queryKey: ["teacher", id],
    queryFn: () => api.get<TeacherDetail>(`/teachers/${id}`),
    retry: false,
  });
  const overview = useQuery({
    queryKey: ["teacher", id, "overview"],
    queryFn: () => api.get<Overview>(`/teachers/${id}/overview`),
    retry: false,
  });
  const t = detail.data;
  const o = overview.data;

  return (
    <div className="space-y-6">
      <BackLink href={"/app/teachers" as Route} label="Teachers" />
      {!t ? (
        <LoadState
          isLoading={detail.isLoading}
          isError={detail.isError}
          notFound={
            detail.error instanceof ApiError && detail.error.status === 404
          }
          what="teacher"
          onRetry={() => void detail.refetch()}
        />
      ) : (
        <>
          <ProfileHeader
            initials={initialsOf(t.firstName, t.lastName)}
            title={`${t.firstName} ${t.lastName}`}
            subtitle={
              <>
                <span className="font-mono">{t.employeeId}</span>
                {t.qualification ? ` · ${t.qualification}` : ""}
              </>
            }
          />
          <EmployeeBody
            records={o}
            details={[
              ["Phone", t.phone ?? null],
              [
                "Date of birth",
                t.dateOfBirth ? formatDate(t.dateOfBirth) : null,
              ],
              ["Address", t.address ?? null],
              ["Joined", t.joinedAt ? formatDate(t.joinedAt) : null],
            ]}
          >
            <DataCard title="Teaching">
              {overview.isLoading ? (
                <div
                  className="bg-muted m-5 h-16 animate-pulse rounded-lg"
                  aria-busy="true"
                />
              ) : (
                <div className="space-y-4 p-5 text-sm">
                  <div>
                    <p className="text-muted-foreground mb-1 text-xs uppercase">
                      Class teacher of
                    </p>
                    {o && o.homeroomClasses.length > 0 ? (
                      <ul className="flex flex-wrap gap-2">
                        {o.homeroomClasses.map((c) => (
                          <li key={c._id}>
                            <Link
                              href={`/app/classes/${c._id}` as Route}
                              className="bg-muted hover:bg-muted/70 rounded-md px-2 py-1"
                            >
                              {c.name}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-muted-foreground">None</p>
                    )}
                  </div>
                  <div>
                    <p className="text-muted-foreground mb-1 text-xs uppercase">
                      Sections
                    </p>
                    {o && o.sections.length > 0 ? (
                      <ul className="space-y-1">
                        {o.sections.map((s) => (
                          <li
                            key={s._id}
                            className="flex justify-between gap-2"
                          >
                            <Link
                              href={`/app/classes/${s.classId}` as Route}
                              className="underline-offset-4 hover:underline"
                            >
                              {s.className ?? "Class"} · {s.name}
                            </Link>
                            <span className="text-muted-foreground">
                              {s.enrolledCount ?? 0} students
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-muted-foreground">None</p>
                    )}
                  </div>
                  <div>
                    <p className="text-muted-foreground mb-1 text-xs uppercase">
                      Subjects
                    </p>
                    {o && o.subjects.length > 0 ? (
                      <p>{o.subjects.map((s) => s.name).join(", ")}</p>
                    ) : (
                      <p className="text-muted-foreground">None</p>
                    )}
                  </div>
                </div>
              )}
            </DataCard>
          </EmployeeBody>
        </>
      )}
    </div>
  );
}
