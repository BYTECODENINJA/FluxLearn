"use client";

import Link from "next/link";
import { use } from "react";
import type { Route } from "next";
import { useQuery } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/api_client";
import type { CurrentEnrollment } from "@/lib/school_data";
import { DataCard, EmptyState } from "@/components/data/data_card";
import {
  BackLink,
  DetailList,
  LoadState,
  ProfileHeader,
  initialsOf,
} from "@/components/records/profile_parts";

interface ParentDetail {
  _id: string;
  firstName: string;
  lastName: string;
  relation: string;
  occupation: string;
  phone?: string | null;
  address?: string | null;
}

interface Overview {
  children: {
    _id: string;
    name: string;
    admissionNumber: string;
    placement: CurrentEnrollment | null;
  }[];
}

export default function ParentProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const detail = useQuery({
    queryKey: ["parent", id],
    queryFn: () => api.get<ParentDetail>(`/parents/${id}`),
    retry: false,
  });
  const overview = useQuery({
    queryKey: ["parent", id, "overview"],
    queryFn: () => api.get<Overview>(`/parents/${id}/overview`),
  });
  const p = detail.data;

  return (
    <div className="space-y-6">
      <BackLink href={"/app/parents" as Route} label="Parents" />
      {!p ? (
        <LoadState
          isLoading={detail.isLoading}
          isError={detail.isError}
          notFound={
            detail.error instanceof ApiError && detail.error.status === 404
          }
          what="parent"
          onRetry={() => void detail.refetch()}
        />
      ) : (
        <>
          <ProfileHeader
            initials={initialsOf(p.firstName, p.lastName)}
            title={`${p.firstName} ${p.lastName}`}
            subtitle={<span className="capitalize">{p.relation}</span>}
          />
          <div className="grid gap-6 lg:grid-cols-2">
            <DataCard title="Details">
              <DetailList
                rows={[
                  [
                    "Relation",
                    <span key="r" className="capitalize">
                      {p.relation}
                    </span>,
                  ],
                  ["Occupation", p.occupation || null],
                  ["Phone", p.phone ?? null],
                  ["Address", p.address ?? null],
                ]}
              />
            </DataCard>
            <DataCard
              title="Children"
              description="Students linked to this parent."
            >
              {overview.isLoading ? (
                <div
                  className="bg-muted m-5 h-16 animate-pulse rounded-lg"
                  aria-busy="true"
                />
              ) : !overview.data || overview.data.children.length === 0 ? (
                <EmptyState title="No children linked" />
              ) : (
                <ul className="divide-y">
                  {overview.data.children.map((c) => (
                    <li
                      key={c._id}
                      className="flex items-center justify-between gap-3 px-5 py-3 text-sm"
                    >
                      <Link
                        href={`/app/students/${c._id}` as Route}
                        className="font-medium underline-offset-4 hover:underline"
                      >
                        {c.name}
                      </Link>
                      <span className="text-muted-foreground text-right">
                        {c.placement
                          ? `${c.placement.className ?? ""} · ${c.placement.sectionName ?? ""}`
                          : "Not placed"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </DataCard>
          </div>
        </>
      )}
    </div>
  );
}
