"use client";

import { schemaResolver } from "@/lib/form";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  createRemarkSchema,
  type CreateRemarkInput,
} from "@fluxlearn/validation/gradebook";
import { api, ApiError } from "@/lib/api_client";
import { FormDrawer } from "@/components/layout/form_drawer";
import { PageHeader } from "@/components/layout/page_header";
import { DataCard, EmptyState } from "@/components/data/data_card";
import { Field } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import { Plus, Trash2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/providers/auth_provider";
import { useCan } from "@/components/permissions/can";
import { ConfirmDialog } from "@/components/layout/confirm_dialog";
import { SectionSelect } from "@/components/school/section_select";

interface StudentRow {
  _id: string;
  firstName: string;
  lastName: string;
  admissionNumber: string;
}

interface RemarkRow {
  _id: string;
  studentId: string;
  authorId: string;
  type: "behavior" | "academic" | "attendance" | "general";
  visibility: "private" | "parent" | "public";
  body: string;
  createdAt: string;
}

const TYPE_STYLE: Record<string, string> = {
  behavior: "bg-[var(--info)]/15 text-[var(--info)]",
  academic: "bg-primary/10 text-primary",
  attendance: "bg-[var(--warning)]/15 text-foreground",
  general: "bg-muted text-muted-foreground",
};

export default function RemarksPage() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const can = useCan();
  const searchParams = useSearchParams();
  // ?section= arrives from My classes.
  const [sectionId, setSectionId] = useState(
    () => searchParams.get("section") ?? ""
  );
  const [studentId, setStudentId] = useState<string>("");
  const [deleting, setDeleting] = useState<RemarkRow | null>(null);

  const studentsQ = useQuery({
    queryKey: ["students", "section", sectionId],
    queryFn: () =>
      api.get<StudentRow[]>("/students", {
        query: { sectionId, pageSize: 100 },
      }),
    enabled: Boolean(sectionId),
  });
  const remove = useMutation({
    mutationFn: (r: RemarkRow) => api.delete(`/remarks/${r._id}`),
    onSuccess: () => {
      toast.success("Remark deleted.");
      setDeleting(null);
      void qc.invalidateQueries({ queryKey: ["remarks", studentId] });
    },
    onError: (err: unknown) => {
      toast.error(
        err instanceof ApiError ? err.message : "Could not delete the remark."
      );
      setDeleting(null);
    },
  });
  const canDelete = (r: RemarkRow) =>
    r.authorId === user?.id || can("school:update:tenant");
  const remarksQ = useQuery({
    queryKey: ["remarks", studentId],
    queryFn: () => api.get<RemarkRow[]>("/remarks", { query: { studentId } }),
    enabled: Boolean(studentId),
  });

  const [creating, setCreating] = useState(false);
  const form = useForm<CreateRemarkInput>({
    resolver: schemaResolver(createRemarkSchema),
    defaultValues: {
      studentId: "",
      type: "general",
      visibility: "parent",
      body: "",
    },
    mode: "onTouched",
  });

  const mutation = useMutation({
    mutationFn: (input: CreateRemarkInput) => api.post("/remarks", input),
    onSuccess: () => {
      toast.success("Remark recorded.");
      void qc.invalidateQueries({ queryKey: ["remarks", studentId] });
      form.reset({
        studentId,
        type: "general",
        visibility: "parent",
        body: "",
      });
      setCreating(false);
    },
    onError: (err: unknown) =>
      toast.error(
        err instanceof ApiError ? err.message : "Could not save remark."
      ),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Remarks"
        description="Per-student notes from teachers and admins. Visibility controls who sees what."
      >
        <Button
          size="sm"
          onClick={() => {
            setCreating(true);
            form.setValue("studentId", studentId);
          }}
          disabled={!studentId}
        >
          <Plus aria-hidden /> Add remark
        </Button>
      </PageHeader>

      <DataCard title="Pick a student">
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <Field label="Section" htmlFor="section">
            <SectionSelect
              id="section"
              value={sectionId}
              onChange={(v) => {
                setSectionId(v);
                setStudentId("");
                setCreating(false);
              }}
              widePermission="remark:read:all"
            />
          </Field>
          <Field label="Student" htmlFor="student">
            <Select
              id="student"
              disabled={!sectionId}
              value={studentId}
              onChange={(e) => {
                setStudentId(e.target.value);
                form.setValue("studentId", e.target.value);
                setCreating(false);
              }}
            >
              <option value="">
                {!sectionId
                  ? "Pick a section first"
                  : studentsQ.isLoading
                    ? "Loading…"
                    : "- pick a student -"}
              </option>
              {(studentsQ.data ?? []).map((s) => (
                <option key={s._id} value={s._id}>
                  {s.admissionNumber} · {s.firstName} {s.lastName}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </DataCard>

      <FormDrawer
        open={creating && Boolean(studentId)}
        title="New remark"
        description="A note on the selected student."
        onClose={() => setCreating(false)}
      >
        <form
          onSubmit={form.handleSubmit((v) =>
            mutation.mutate({ ...v, studentId })
          )}
          className="space-y-4"
          noValidate
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Type"
              htmlFor="type"
              error={form.formState.errors.type?.message}
            >
              <Select id="type" {...form.register("type")}>
                <option value="general">General</option>
                <option value="academic">Academic</option>
                <option value="behavior">Behavior</option>
                <option value="attendance">Attendance</option>
              </Select>
            </Field>
            <Field
              label="Visibility"
              htmlFor="visibility"
              error={form.formState.errors.visibility?.message}
            >
              <Select id="visibility" {...form.register("visibility")}>
                <option value="private">Private - only staff</option>
                <option value="parent">
                  Parent - also visible to the parent
                </option>
                <option value="public">
                  Public - visible to the student too
                </option>
              </Select>
            </Field>
          </div>
          <Field
            label="Note"
            htmlFor="body"
            error={form.formState.errors.body?.message}
          >
            <Textarea
              id="body"
              placeholder="What should the family know about this student?"
              {...form.register("body")}
            />
          </Field>
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? "Saving…" : "Save remark"}
          </Button>
        </form>
      </FormDrawer>

      {studentId ? (
        <DataCard>
          {remarksQ.isLoading ? (
            <div className="text-muted-foreground p-5 text-sm">Loading…</div>
          ) : (remarksQ.data ?? []).length === 0 ? (
            <EmptyState title="No remarks for this student yet" />
          ) : (
            <ul className="divide-border divide-y">
              {remarksQ.data!.map((r) => (
                <li key={r._id} className="px-5 py-4">
                  <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`rounded px-2 py-0.5 capitalize ${TYPE_STYLE[r.type] ?? ""}`}
                    >
                      {r.type}
                    </span>
                    <span className="border-border rounded border px-2 py-0.5 capitalize">
                      {r.visibility}
                    </span>
                    <span className="text-muted-foreground">
                      {new Date(r.createdAt).toLocaleString()}
                    </span>
                    {canDelete(r) ? (
                      <button
                        type="button"
                        className="text-muted-foreground hover:text-destructive ml-auto inline-flex min-h-8 items-center gap-1 rounded px-2"
                        onClick={() => setDeleting(r)}
                      >
                        <Trash2 className="size-3.5" aria-hidden /> Delete
                      </button>
                    ) : null}
                  </div>
                  <p className="text-sm whitespace-pre-wrap">{r.body}</p>
                </li>
              ))}
            </ul>
          )}
        </DataCard>
      ) : (
        <EmptyState title="Pick a section and student to view or add remarks." />
      )}

      <ConfirmDialog
        open={deleting !== null}
        title="Delete this remark?"
        description="The family will no longer see it. The deletion is kept in the audit log."
        pending={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting)}
        onClose={() => !remove.isPending && setDeleting(null)}
      />
    </div>
  );
}
