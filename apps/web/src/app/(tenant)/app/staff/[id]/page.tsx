"use client";

import { use } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/api_client";
import { formatDate } from "@/lib/format";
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
import { type Route } from "next";

interface StaffDetail {
  _id: string;
  employeeId: string;
  firstName: string;
  lastName: string;
  designation: string;
  department: string;
  phone?: string | null;
  dateOfBirth?: string | null;
  address?: string | null;
  joinedAt?: string | null;
}

export default function StaffProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const detail = useQuery({
    queryKey: ["staff-member", id],
    queryFn: () => api.get<StaffDetail>(`/staff/${id}`),
    retry: false,
  });
  const overview = useQuery({
    queryKey: ["staff-member", id, "overview"],
    queryFn: () => api.get<EmployeeRecords>(`/staff/${id}/overview`),
    retry: false,
  });
  const m = detail.data;

  return (
    <div className="space-y-6">
      <BackLink href={"/app/staff" as Route} label="Staff" />
      {!m ? (
        <LoadState
          isLoading={detail.isLoading}
          isError={detail.isError}
          notFound={
            detail.error instanceof ApiError && detail.error.status === 404
          }
          what="staff member"
          onRetry={() => void detail.refetch()}
        />
      ) : (
        <>
          <ProfileHeader
            initials={initialsOf(m.firstName, m.lastName)}
            title={`${m.firstName} ${m.lastName}`}
            subtitle={
              <>
                <span className="font-mono">{m.employeeId}</span>
                {m.designation ? ` · ${m.designation}` : ""}
                {m.department ? ` · ${m.department}` : ""}
              </>
            }
          />
          <EmployeeBody
            records={overview.data}
            details={[
              ["Phone", m.phone ?? null],
              [
                "Date of birth",
                m.dateOfBirth ? formatDate(m.dateOfBirth) : null,
              ],
              ["Address", m.address ?? null],
              ["Joined", m.joinedAt ? formatDate(m.joinedAt) : null],
            ]}
          />
        </>
      )}
    </div>
  );
}
