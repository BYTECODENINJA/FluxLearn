"use client";

import { useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api_client";
import { PageHeader } from "@/components/layout/page_header";
import { DataCard, EmptyState } from "@/components/data/data_card";
import { SimpleTable, type Column } from "@/components/data/simple_table";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown_menu";
import { SAMPLE_SCHOOLS } from "@/lib/sample_data";
import { useSampleMode } from "@/providers/sample_mode";
import {
  usePlatformStore,
  type SchoolStatusFilter,
} from "@/stores/platform_store";
import { Filter, MoreHorizontal, Plus } from "lucide-react";

interface SchoolRow {
  _id: string;
  name: string;
  type: string;
  contactEmail: string;
  expectedStudentCount: number;
  status: "pending_approval" | "active" | "suspended" | "rejected";
  createdAt: string;
}

const STATUS_LABEL: Record<SchoolRow["status"], string> = {
  pending_approval: "Pending",
  active: "Active",
  suspended: "Suspended",
  rejected: "Rejected",
};

const STATUS_STYLE: Record<SchoolRow["status"], string> = {
  pending_approval: "bg-[var(--warning)]/15 text-foreground",
  active: "bg-[var(--success)]/15 text-success",
  suspended: "bg-[var(--destructive)]/15 text-danger",
  rejected: "bg-muted text-muted-foreground line-through",
};

const FILTER_OPTIONS: { value: SchoolStatusFilter; label: string }[] = [
  { value: "all", label: "All schools" },
  { value: "pending_approval", label: "Pending" },
  { value: "active", label: "Active" },
  { value: "suspended", label: "Suspended" },
  { value: "rejected", label: "Rejected" },
];

export function SchoolsDirectory({
  title,
  description,
  fixedStatus,
}: {
  title: string;
  description: string;
  fixedStatus?: SchoolStatusFilter;
}) {
  const storedStatus = usePlatformStore((s) => s.schoolStatusFilter);
  const setStatus = usePlatformStore((s) => s.setSchoolStatusFilter);
  const status = fixedStatus ?? storedStatus;
  const sample = useSampleMode();
  const qc = useQueryClient();
  const schools = useQuery({
    queryKey: ["platform-schools", status],
    queryFn: () =>
      api.get<SchoolRow[]>("/platform/schools", {
        query: { status: status === "all" ? undefined : status },
      }),
    enabled: !sample.on,
  });
  const data = sample.on
    ? SAMPLE_SCHOOLS.filter((row) => status === "all" || row.status === status)
    : schools.data;
  const isLoading = sample.busy || (!sample.on && schools.isLoading);

  const approve = useMutation({
    mutationFn: (id: string) => api.post(`/platform/schools/${id}/approve`),
    onSuccess: () => {
      toast.success("School approved.");
      void qc.invalidateQueries({ queryKey: ["platform-schools"] });
      void qc.invalidateQueries({ queryKey: ["platform-stats"] });
    },
    onError: (err: unknown) =>
      toast.error(err instanceof ApiError ? err.message : "Could not approve."),
  });

  const reactivate = useMutation({
    mutationFn: (id: string) => api.post(`/platform/schools/${id}/reactivate`),
    onSuccess: () => {
      toast.success("School reactivated.");
      void qc.invalidateQueries({ queryKey: ["platform-schools"] });
      void qc.invalidateQueries({ queryKey: ["platform-stats"] });
    },
    onError: (err: unknown) =>
      toast.error(
        err instanceof ApiError ? err.message : "Could not reactivate."
      ),
  });

  const [reasonModal, setReasonModal] = useState<null | {
    schoolId: string;
    action: "reject" | "suspend";
    schoolName: string;
  }>(null);

  const activeFilterLabel =
    FILTER_OPTIONS.find((o) => o.value === status)?.label ?? "All schools";

  const cols: Column<SchoolRow>[] = [
    {
      key: "name",
      header: "School",
      render: (r) =>
        // Sample schools don't exist on the server: no details page, no actions.
        sample.on ? (
          <span className="font-medium">{r.name}</span>
        ) : (
          <Link
            href={`/platform/schools/${r._id}` as Route}
            className="hover:text-primary font-medium underline-offset-4 hover:underline"
          >
            {r.name}
          </Link>
        ),
    },
    {
      key: "type",
      header: "Type",
      render: (r) => <span className="capitalize">{r.type}</span>,
    },
    {
      key: "email",
      header: "Contact",
      render: (r) => <span className="text-xs">{r.contactEmail}</span>,
    },
    {
      key: "students",
      header: "Students",
      render: (r) => (
        <span className="tabular-nums">{r.expectedStudentCount}</span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (r) => (
        <span
          className={`rounded px-2 py-0.5 text-xs ${STATUS_STYLE[r.status]}`}
        >
          {STATUS_LABEL[r.status]}
        </span>
      ),
    },
    {
      key: "actions",
      header: "",
      render: (r) =>
        sample.on ? null : (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Open actions">
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>{r.name}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href={`/platform/schools/${r._id}` as Route}>
                  View details
                </Link>
              </DropdownMenuItem>
              {r.status === "pending_approval" ? (
                <>
                  <DropdownMenuItem
                    onSelect={() => approve.mutate(r._id)}
                    disabled={approve.isPending}
                  >
                    Approve
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() =>
                      setReasonModal({
                        schoolId: r._id,
                        action: "reject",
                        schoolName: r.name,
                      })
                    }
                    className="text-danger focus:text-danger"
                  >
                    Reject…
                  </DropdownMenuItem>
                </>
              ) : null}
              {r.status === "active" ? (
                <DropdownMenuItem
                  onSelect={() =>
                    setReasonModal({
                      schoolId: r._id,
                      action: "suspend",
                      schoolName: r.name,
                    })
                  }
                  className="text-danger focus:text-danger"
                >
                  Suspend…
                </DropdownMenuItem>
              ) : null}
              {r.status === "suspended" ? (
                <DropdownMenuItem
                  onSelect={() => reactivate.mutate(r._id)}
                  disabled={reactivate.isPending}
                >
                  Reactivate
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title={title} description={description}>
        {fixedStatus ? null : (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                <Filter />
                {activeFilterLabel}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Filter by status</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {FILTER_OPTIONS.map((o) => (
                <DropdownMenuItem
                  key={o.value}
                  onSelect={() => setStatus(o.value)}
                  className={status === o.value ? "bg-accent/40" : ""}
                >
                  {o.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        <Button asChild size="sm">
          <Link href={"/platform/schools/new" as Route}>
            <Plus /> New school
          </Link>
        </Button>
      </PageHeader>

      <DataCard>
        <SimpleTable
          rows={data}
          columns={cols}
          isLoading={isLoading}
          empty={<EmptyState title="No schools match this filter" />}
        />
      </DataCard>

      {reasonModal ? (
        <ReasonModal
          schoolId={reasonModal.schoolId}
          action={reasonModal.action}
          schoolName={reasonModal.schoolName}
          onClose={() => setReasonModal(null)}
          onDone={() => {
            setReasonModal(null);
            void qc.invalidateQueries({ queryKey: ["platform-schools"] });
            void qc.invalidateQueries({ queryKey: ["platform-stats"] });
          }}
        />
      ) : null}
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
