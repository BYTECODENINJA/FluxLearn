"use client";

import { use, useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  BadgeCheck,
  Building2,
  Calendar,
  Mail,
  MoreHorizontal,
  Phone,
  UserCog,
  Users,
} from "lucide-react";
import { api, ApiError } from "@/lib/api_client";
import { ForceTransferDrawer } from "@/components/platform/force_transfer_dialog";
import { DataCard, EmptyState } from "@/components/data/data_card";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown_menu";

interface SchoolDetail {
  school: {
    _id: string;
    name: string;
    type: string;
    address: string;
    contactEmail: string;
    contactPhone: string;
    expectedStudentCount: number;
    status: "pending_approval" | "active" | "suspended" | "rejected";
    approvedAt: string | null;
    rejectedAt: string | null;
    rejectedReason: string | null;
    suspendedAt: string | null;
    suspendedReason: string | null;
    createdAt: string;
  };
  owner: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    isActive: boolean;
    emailVerifiedAt: string | null;
  } | null;
  approver: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
  } | null;
  memberCount: number;
  recentActivity: {
    id: string;
    action: string;
    resource: string;
    actorRoleAtTime: string;
    createdAt: string;
  }[];
}

const STATUS_LABEL: Record<SchoolDetail["school"]["status"], string> = {
  pending_approval: "Pending approval",
  active: "Active",
  suspended: "Suspended",
  rejected: "Rejected",
};

const STATUS_STYLE: Record<SchoolDetail["school"]["status"], string> = {
  pending_approval: "bg-[var(--warning)]/15 text-foreground",
  active: "bg-[var(--success)]/15 text-success",
  suspended: "bg-[var(--destructive)]/15 text-danger",
  rejected: "bg-muted text-muted-foreground line-through",
};

export default function PlatformSchoolDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const qc = useQueryClient();
  const { data, isLoading, isError } = useQuery({
    queryKey: ["platform-school", id],
    queryFn: () => api.get<SchoolDetail>(`/platform/schools/${id}`),
  });

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ["platform-school", id] });
    void qc.invalidateQueries({ queryKey: ["platform-schools"] });
    void qc.invalidateQueries({ queryKey: ["platform-stats"] });
  };

  const approve = useMutation({
    mutationFn: () => api.post(`/platform/schools/${id}/approve`),
    onSuccess: () => {
      toast.success("School approved.");
      invalidate();
    },
    onError: (err: unknown) =>
      toast.error(err instanceof ApiError ? err.message : "Could not approve."),
  });
  const reactivate = useMutation({
    mutationFn: () => api.post(`/platform/schools/${id}/reactivate`),
    onSuccess: () => {
      toast.success("School reactivated.");
      invalidate();
    },
    onError: (err: unknown) =>
      toast.error(
        err instanceof ApiError ? err.message : "Could not reactivate."
      ),
  });

  const [reasonModal, setReasonModal] = useState<null | "reject" | "suspend">(
    null
  );
  const [forcing, setForcing] = useState(false);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="bg-muted h-8 w-1/3 animate-pulse rounded" />
        <div className="bg-muted h-32 w-full animate-pulse rounded" />
        <div className="bg-muted h-64 w-full animate-pulse rounded" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="py-10">
        <EmptyState
          title="School not found"
          description="It may have been removed, or you don't have access."
          action={
            <Button asChild variant="outline" size="sm">
              <Link href={"/platform/schools" as Route}>
                <ArrowLeft /> Back to schools
              </Link>
            </Button>
          }
        />
      </div>
    );
  }

  const { school, owner, approver, memberCount, recentActivity } = data;

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={"/platform/schools" as Route}
          className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
        >
          <ArrowLeft className="size-4" /> All schools
        </Link>
      </div>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <div className="text-muted-foreground inline-flex items-center gap-2 text-xs font-medium tracking-wide uppercase">
            <Building2 className="text-primary size-4" /> School
          </div>
          <h1 className="text-3xl font-semibold tracking-tight">
            {school.name}
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span
              className={`rounded px-2 py-0.5 text-xs ${STATUS_STYLE[school.status]}`}
            >
              {STATUS_LABEL[school.status]}
            </span>
            <span className="text-muted-foreground capitalize">
              {school.type}
            </span>
            <span className="text-muted-foreground">·</span>
            <span className="text-muted-foreground">
              Applied {new Date(school.createdAt).toLocaleDateString()}
            </span>
          </div>
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline">
              <MoreHorizontal /> Actions
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Manage school</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {school.status === "pending_approval" ? (
              <>
                <DropdownMenuItem
                  onSelect={() => approve.mutate()}
                  disabled={approve.isPending}
                >
                  Approve application
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => setReasonModal("reject")}
                  className="text-danger focus:text-danger"
                >
                  Reject…
                </DropdownMenuItem>
              </>
            ) : null}
            {school.status === "active" ? (
              <DropdownMenuItem
                onSelect={() => setReasonModal("suspend")}
                className="text-danger focus:text-danger"
              >
                Suspend…
              </DropdownMenuItem>
            ) : null}
            {school.status === "suspended" ? (
              <DropdownMenuItem
                onSelect={() => reactivate.mutate()}
                disabled={reactivate.isPending}
              >
                Reactivate
              </DropdownMenuItem>
            ) : null}
            {school.status === "active" || school.status === "suspended" ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => setForcing(true)}>
                  Force admin transfer…
                </DropdownMenuItem>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {school.status === "suspended" && school.suspendedReason ? (
        <div className="border-danger/40 text-danger rounded-lg border bg-[var(--destructive)]/5 p-4 text-sm">
          <p className="font-medium">Suspended</p>
          <p className="mt-1">{school.suspendedReason}</p>
        </div>
      ) : null}
      {school.status === "rejected" && school.rejectedReason ? (
        <div className="border-border bg-muted rounded-lg border p-4 text-sm">
          <p className="font-medium">Rejected</p>
          <p className="text-muted-foreground mt-1">{school.rejectedReason}</p>
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-3">
        <DataCard title="Institution">
          <dl className="divide-border divide-y text-sm">
            <Row
              icon={Mail}
              label="Contact email"
              value={school.contactEmail}
            />
            <Row
              icon={Phone}
              label="Contact phone"
              value={school.contactPhone}
            />
            <Row icon={Building2} label="Address" value={school.address} />
            <Row
              icon={Users}
              label="Expected students"
              value={`~${school.expectedStudentCount}`}
            />
            <Row
              icon={Users}
              label="Members on platform"
              value={memberCount.toString()}
            />
          </dl>
        </DataCard>

        <DataCard title="Founding admin">
          {owner ? (
            <dl className="divide-border divide-y text-sm">
              <Row
                icon={UserCog}
                label="Name"
                value={`${owner.firstName} ${owner.lastName}`}
              />
              <Row icon={Mail} label="Email" value={owner.email} />
              <Row
                icon={BadgeCheck}
                label="Email verified"
                value={
                  owner.emailVerifiedAt
                    ? new Date(owner.emailVerifiedAt).toLocaleDateString()
                    : "Not yet"
                }
              />
              <Row
                icon={BadgeCheck}
                label="Account active"
                value={owner.isActive ? "Yes" : "No"}
              />
            </dl>
          ) : (
            <EmptyState title="No owner on file" />
          )}
        </DataCard>

        <DataCard title="Lifecycle">
          <dl className="divide-border divide-y text-sm">
            <Row
              icon={Calendar}
              label="Applied"
              value={new Date(school.createdAt).toLocaleString()}
            />
            <Row
              icon={Calendar}
              label="Approved"
              value={
                school.approvedAt
                  ? new Date(school.approvedAt).toLocaleString()
                  : "—"
              }
            />
            <Row
              icon={UserCog}
              label="Approver"
              value={
                approver ? `${approver.firstName} ${approver.lastName}` : "_"
              }
            />
            <Row
              icon={Calendar}
              label="Suspended"
              value={
                school.suspendedAt
                  ? new Date(school.suspendedAt).toLocaleString()
                  : "—"
              }
            />
            <Row
              icon={Calendar}
              label="Rejected"
              value={
                school.rejectedAt
                  ? new Date(school.rejectedAt).toLocaleString()
                  : "—"
              }
            />
          </dl>
        </DataCard>
      </div>

      <DataCard
        title="Recent activity"
        description="Last 20 audit-log entries for this tenant."
      >
        {recentActivity.length === 0 ? (
          <EmptyState title="No activity yet" />
        ) : (
          <ul className="divide-border divide-y">
            {recentActivity.map((a) => (
              <li
                key={a.id}
                className="flex items-center justify-between gap-4 px-5 py-3 text-sm"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">{a.action}</p>
                  <p className="text-muted-foreground text-xs">
                    {a.resource}
                    {a.actorRoleAtTime ? ` · ${a.actorRoleAtTime}` : ""}
                  </p>
                </div>
                <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                  {new Date(a.createdAt).toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        )}
      </DataCard>

      <ForceTransferDrawer
        open={forcing}
        schoolId={id}
        schoolName={school.name}
        onClose={() => setForcing(false)}
        onDone={() => {
          setForcing(false);
          invalidate();
        }}
      />

      {reasonModal ? (
        <ReasonModal
          schoolId={id}
          action={reasonModal}
          schoolName={school.name}
          onClose={() => setReasonModal(null)}
          onDone={() => {
            setReasonModal(null);
            invalidate();
          }}
        />
      ) : null}
    </div>
  );
}

function Row({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 px-5 py-3">
      <dt className="text-muted-foreground inline-flex items-center gap-2 text-xs">
        <Icon className="size-3.5" aria-hidden /> {label}
      </dt>
      <dd className="text-foreground max-w-[60%] truncate text-sm">{value}</dd>
    </div>
  );
}

function ReasonModal({
  schoolId,
  action,
  schoolName,
  onClose,
  onDone,
}: {
  schoolId: string;
  action: "reject" | "suspend";
  schoolName: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [reason, setReason] = useState("");
  const mutation = useMutation({
    mutationFn: () =>
      api.post(`/platform/schools/${schoolId}/${action}`, { reason }),
    onSuccess: () => {
      toast.success(
        action === "reject" ? "School rejected." : "School suspended."
      );
      onDone();
    },
    onError: (err: unknown) =>
      toast.error(
        err instanceof ApiError ? err.message : `Could not ${action}.`
      ),
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close"
        className="bg-foreground/40 absolute inset-0"
        onClick={onClose}
      />
      <div className="bg-card border-border relative w-full max-w-md rounded-lg border p-6 shadow-lg">
        <h2 className="text-lg font-semibold capitalize">
          {action} {schoolName}
        </h2>
        <p className="text-muted-foreground mt-1 text-sm">
          {action === "suspend"
            ? "Suspending freezes all logins for this school. Reason will be shown to the admin."
            : "Rejecting closes the application. Reason will be emailed to the applicant."}
        </p>
        <div className="mt-4">
          <Field label="Reason" htmlFor="reason">
            <Input
              id="reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Briefly explain why"
            />
          </Field>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            size="sm"
            variant="destructive"
            onClick={() => mutation.mutate()}
            disabled={reason.length < 3 || mutation.isPending}
          >
            {mutation.isPending
              ? "Saving…"
              : action === "suspend"
                ? "Suspend"
                : "Reject"}
          </Button>
        </div>
      </div>
    </div>
  );
}
