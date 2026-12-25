"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, Plus, X } from "lucide-react";
import {
  createLeaveSchema,
  LEAVE_TYPES,
} from "@fluxlearn/validation/operations";
import { api } from "@/lib/api_client";
import {
  applyServerErrors,
  blankToUndefined,
  errorMessage,
  schemaResolver,
  todayISO,
} from "@/lib/form";
import { formatDate } from "@/lib/format";
import { useLinkedStudents, useMyLinks } from "@/lib/me_data";
import { useListParams } from "@/lib/use_list_params";
import { useCan } from "@/components/permissions/can";
import { PageHeader } from "@/components/layout/page_header";
import { FormDrawer } from "@/components/layout/form_drawer";
import { DataCard, EmptyState } from "@/components/data/data_card";
import { SimpleTable, type Column } from "@/components/data/simple_table";
import { Pager } from "@/components/data/pager";
import { StatusPill } from "@/components/records/status_pil";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

interface LeaveRow {
  _id: string;
  subject: "student" | "teacher" | "staff";
  person: string;
  type: string;
  fromDate: string;
  toDate: string;
  days: number;
  reason: string;
  status: "pending" | "approved" | "rejected" | "cancelled";
  requestedBy: string | null;
  isMine: boolean;
  decidedBy: string | null;
  decisionNote: string;
  createdAt: string;
}

const STATUS_TONE: Record<LeaveRow["status"], string> = {
  pending: "late",
  approved: "present",
  rejected: "absent",
  cancelled: "cancelled",
};

function range(r: LeaveRow) {
  return r.fromDate.slice(0, 10) === r.toDate.slice(0, 10)
    ? formatDate(r.fromDate)
    : `${formatDate(r.fromDate)} - ${formatDate(r.toDate)}`;
}

export default function LeavePage() {
  const can = useCan();
  const mine = can("leave:request");
  const all = can("leave:read:all");
  return (
    <div className="space-y-6">
      <PageHeader
        title="Leave"
        description="Ask for time off, and see what's been decided."
      />
      {mine && all ? (
        <Tabs defaultValue="approvals" className="space-y-4">
          <TabsList>
            <TabsTrigger value="approvals">Approvals</TabsTrigger>
            <TabsTrigger value="mine">My requests</TabsTrigger>
          </TabsList>
          <TabsContent value="approvals">
            <Approvals />
          </TabsContent>
          <TabsContent value="mine">
            <MyRequests />
          </TabsContent>
        </Tabs>
      ) : all ? (
        <Approvals />
      ) : (
        <MyRequests />
      )}
    </div>
  );
}

function MyRequests() {
  const qc = useQueryClient();
  const [asking, setAsking] = useState(false);
  const q = useQuery({
    queryKey: ["leave", "mine"],
    queryFn: () =>
      api.getPage<LeaveRow[]>("/leave", { scope: "mine", pageSize: 50 }),
  });
  const cancel = useMutation({
    mutationFn: (id: string) => api.post(`/leave/${id}/cancel`),
    onSuccess: () => {
      toast.success("Request cancelled.");
      void qc.invalidateQueries({ queryKey: ["leave"] });
    },
    onError: (err) =>
      toast.error(errorMessage(err, "The request could not be cancelled.")),
  });
  const columns: Column<LeaveRow>[] = [
    {
      key: "when",
      header: "Dates",
      render: (r) => (
        <span>
          <span className="font-medium">{range(r)}</span>
          <span className="text-muted-foreground block text-xs">
            {r.days} school day{r.days === 1 ? "" : "s"} · {r.person}
          </span>
        </span>
      ),
    },
    {
      key: "type",
      header: "Type",
      render: (r) => <span className="capitalize">{r.type}</span>,
    },
    {
      key: "reason",
      header: "Reason",
      render: (r) => <span className="line-clamp-2">{r.reason}</span>,
      hideOnMobile: true,
    },
    {
      key: "status",
      header: "Status",
      render: (r) => (
        <span>
          <StatusPill
            status={STATUS_TONE[r.status]}
            label={r.status.charAt(0).toUpperCase() + r.status.slice(1)}
          />
          {r.decisionNote ? (
            <span className="text-muted-foreground block text-xs">
              {r.decisionNote}
            </span>
          ) : null}
        </span>
      ),
    },
    {
      key: "actions",
      header: "",
      render: (r) =>
        r.status === "pending" ? (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => cancel.mutate(r._id)}
            disabled={cancel.isPending}
          >
            Cancel
          </Button>
        ) : null,
    },
  ];
  return (
    <>
      <DataCard>
        <div className="flex items-center justify-between gap-3 border-b px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold">My requests</h2>
            <p className="text-muted-foreground text-xs">
              Approved days show as excused in attendance.
            </p>
          </div>
          <Button size="sm" onClick={() => setAsking(true)}>
            <Plus aria-hidden /> Request leave
          </Button>
        </div>
        <SimpleTable
          rows={q.data?.items}
          columns={columns}
          isLoading={q.isLoading}
          isError={q.isError}
          onRetry={() => void q.refetch()}
          empty={<EmptyState title="No requests yet" />}
        />
      </DataCard>
      <RequestDrawer open={asking} onClose={() => setAsking(false)} />
    </>
  );
}

interface RequestValues {
  // Unset ("Myself", or no picker at all) - the schema's studentId is optional.
  studentId?: string;
  type: (typeof LEAVE_TYPES)[number];
  fromDate: string;
  toDate: string;
  reason: string;
}

function RequestDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const { links } = useMyLinks();
  const students = useLinkedStudents();
  const children = (students.data ?? []).filter((s) => s.relation === "child");
  const isParent =
    Boolean(links?.parent) &&
    !links?.student &&
    !links?.teacher &&
    !links?.staff;
  const form = useForm<RequestValues>({
    resolver: schemaResolver(createLeaveSchema),
    defaultValues: {
      studentId: undefined,
      type: "sick",
      fromDate: todayISO(),
      toDate: todayISO(),
      reason: "",
    },
  });
  const save = useMutation({
    mutationFn: (v: RequestValues) =>
      api.post("/leave", { ...v, studentId: v.studentId || undefined }),
    onSuccess: () => {
      toast.success("Request sent.");
      form.reset();
      void qc.invalidateQueries({ queryKey: ["leave"] });
      onClose();
    },
    onError: (err) => {
      if (
        !applyServerErrors(err, form.setError, [
          "studentId",
          "fromDate",
          "toDate",
          "reason",
        ])
      ) {
        toast.error(errorMessage(err, "The request could not be sent."));
      }
    },
  });
  const e = form.formState.errors;
  return (
    <FormDrawer
      open={open}
      title="Request leave"
      description="The school's approvers see it on their Leave page and decide. The outcome shows here under My requests."
      onClose={onClose}
    >
      <form
        className="space-y-4"
        onSubmit={form.handleSubmit((v) => save.mutate(v))}
        noValidate
      >
        {isParent || children.length > 0 ? (
          <Field label="For" htmlFor="lv-student" error={e.studentId?.message}>
            <Select
              id="lv-student"
              {...form.register("studentId", { setValueAs: blankToUndefined })}
            >
              {!isParent ? (
                <option value="">Myself</option>
              ) : (
                <option value="">— pick a child —</option>
              )}
              {children.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}
        <Field label="Type" htmlFor="lv-type">
          <Select id="lv-type" {...form.register("type")}>
            {LEAVE_TYPES.map((t) => (
              <option key={t} value={t} className="capitalize">
                {t.charAt(0).toUpperCase() + t.slice(1)}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="From" htmlFor="lv-from" error={e.fromDate?.message}>
            <Input id="lv-from" type="date" {...form.register("fromDate")} />
          </Field>
          <Field label="To" htmlFor="lv-to" error={e.toDate?.message}>
            <Input id="lv-to" type="date" {...form.register("toDate")} />
          </Field>
        </div>
        <Field label="Reason" htmlFor="lv-reason" error={e.reason?.message}>
          <Textarea id="lv-reason" rows={4} {...form.register("reason")} />
        </Field>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? "Sending..." : "Send request"}
        </Button>
      </form>
    </FormDrawer>
  );
}

const KEYS = ["status"] as const;

function Approvals() {
  const can = useCan();
  const qc = useQueryClient();
  const url = useListParams(KEYS);
  const status = url.values.status || "pending";
  const [noteFor, setNoteFor] = useState<{
    row: LeaveRow;
    decision: "approved" | "rejected";
  } | null>(null);
  const [note, setNote] = useState("");
  const q = useQuery({
    queryKey: ["leave", "all", status, url.page],
    queryFn: () =>
      api.getPage<LeaveRow[]>("/leave", {
        scope: "all",
        status: status === "any" ? undefined : status,
        page: url.page,
        pageSize: 25,
      }),
  });
  const decide = useMutation({
    mutationFn: (v: {
      id: string;
      decision: "approved" | "rejected";
      note: string;
    }) =>
      api.post<{ excusedDays: number }>(`/leave/${v.id}/decide`, {
        decision: v.decision,
        note: v.note,
      }),
    onSuccess: (d, v) => {
      toast.success(
        v.decision === "approved"
          ? `Approved. ${d.excusedDays} day${d.excusedDays === 1 ? "" : "s"} marked excused.`
          : "Request declined."
      );
      setNoteFor(null);
      setNote("");
      void qc.invalidateQueries({ queryKey: ["leave"] });
    },
    onError: (err) =>
      toast.error(errorMessage(err, "The decision could not be saved.")),
  });
  const columns: Column<LeaveRow>[] = [
    {
      key: "who",
      header: "Person",
      render: (r) => (
        <span>
          <span className="font-medium">{r.person}</span>
          <span className="text-muted-foreground block text-xs">
            <span className="capitalize">{r.subject}</span>
            {r.requestedBy && r.subject === "student"
              ? ` · asked by ${r.requestedBy}`
              : ""}
          </span>
        </span>
      ),
    },
    {
      key: "when",
      header: "Dates",
      render: (r) => (
        <span>
          {range(r)}
          <span className="text-muted-foreground block text-xs">
            {r.days} school day{r.days === 1 ? "" : "s"} ·{" "}
            <span className="capitalize">{r.type}</span>
          </span>
        </span>
      ),
    },
    {
      key: "reason",
      header: "Reason",
      render: (r) => <span className="line-clamp-2">{r.reason}</span>,
      hideOnMobile: true,
    },
    {
      key: "status",
      header: "Status",
      render: (r) => (
        <span>
          <StatusPill
            status={STATUS_TONE[r.status]}
            label={r.status.charAt(0).toUpperCase() + r.status.slice(1)}
          />
          {r.decidedBy ? (
            <span className="text-muted-foreground block text-xs">
              by {r.decidedBy}
            </span>
          ) : null}
        </span>
      ),
    },
    {
      key: "actions",
      header: "",
      render: (r) =>
        r.status === "pending" && can("leave:approve") && !r.isMine ? (
          <span className="flex gap-1.5">
            <Button
              size="sm"
              onClick={() => setNoteFor({ row: r, decision: "approved" })}
            >
              <Check /> Approve
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setNoteFor({ row: r, decision: "rejected" })}
            >
              <X /> Decline
            </Button>
          </span>
        ) : null,
    },
  ];
  return (
    <DataCard>
      <div
        className="flex flex-wrap gap-2 border-b p-4"
        role="group"
        aria-label="Filter by status"
      >
        {(["pending", "approved", "rejected", "any"] as const).map((s) => (
          <Button
            key={s}
            size="sm"
            variant={status === s ? "default" : "outline"}
            onClick={() => url.set({ status: s === "pending" ? "" : s })}
          >
            {s === "any" ? "All" : s.charAt(0).toUpperCase() + s.slice(1)}
          </Button>
        ))}
      </div>
      <SimpleTable
        rows={q.data?.items}
        columns={columns}
        isLoading={q.isLoading}
        isError={q.isError}
        onRetry={() => void q.refetch()}
        empty={
          <EmptyState
            title={
              status === "pending"
                ? "Nothing waiting for a decision"
                : "No requests"
            }
          />
        }
      />
      {q.data ? (
        <Pager
          page={q.data.page}
          totalPages={q.data.totalPages}
          total={q.data.total}
          onPage={url.setPage}
        />
      ) : null}
      <FormDrawer
        open={noteFor !== null}
        title={
          noteFor?.decision === "approved" ? "Approve leave" : "Decline leave"
        }
        description={
          noteFor ? `${noteFor.row.person} · ${range(noteFor.row)}` : undefined
        }
        onClose={() => setNoteFor(null)}
      >
        <div className="space-y-4">
          <Field
            label="Note (optional)"
            htmlFor="lv-note"
            hint="The person who asked sees this."
          >
            <Input
              id="lv-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </Field>
          <Button
            onClick={() =>
              noteFor &&
              decide.mutate({
                id: noteFor.row._id,
                decision: noteFor.decision,
                note,
              })
            }
            disabled={decide.isPending}
            variant={
              noteFor?.decision === "rejected" ? "destructive" : "default"
            }
          >
            {decide.isPending
              ? "Saving..."
              : noteFor?.decision === "approved"
                ? "Approve"
                : "Decline"}
          </Button>
        </div>
      </FormDrawer>
    </DataCard>
  );
}
