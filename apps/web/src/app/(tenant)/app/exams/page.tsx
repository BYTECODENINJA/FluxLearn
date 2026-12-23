"use client";

import { schemaResolver } from "@/lib/form";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  createExamSchema,
  updateExamSchema,
  type CreateExamInput,
} from "@fluxlearn/validation/gradebook";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toDateInput } from "@/lib/form";
import { useDeleteRecord, useRecordDrawer } from "@/lib/use_records";
import { useCan } from "@/components/permissions/can";
import { RowActions } from "@/components/data/row_actions";
import { ConfirmDialog } from "@/components/layout/confirm_dialog";
import { api, ApiError } from "@/lib/api_client";
import { FormDrawer } from "@/components/layout/form_drawer";
import { PageHeader } from "@/components/layout/page_header";
import { DataCard, EmptyState } from "@/components/data/data_card";
import { Pager, usePagedList } from "@/components/data/pager";
import { SimpleTable, type Column } from "@/components/data/simple_table";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";

interface ExamRow {
  _id: string;
  name: string;
  academicYearId: string;
  startDate: string;
  endDate: string;
  maxMarks: number;
  description?: string;
}

interface YearRow {
  _id: string;
  name: string;
  isCurrent: boolean;
}

const baseColumns: Column<ExamRow>[] = [
  {
    key: "name",
    header: "Name",
    render: (r) => <span className="font-medium">{r.name}</span>,
  },
  {
    key: "start",
    header: "Starts",
    render: (r) => new Date(r.startDate).toLocaleDateString(),
  },
  {
    key: "end",
    header: "Ends",
    render: (r) => new Date(r.endDate).toLocaleDateString(),
  },
  { key: "max", header: "Max marks", render: (r) => r.maxMarks },
];

const EMPTY: CreateExamInput = {
  academicYearId: "",
  name: "",
  startDate: new Date(),
  endDate: new Date(),
  maxMarks: 100,
  subjectIds: [],
  classIds: [],
  description: "",
};

export default function ExamsPage() {
  const qc = useQueryClient();
  const years = useQuery({
    queryKey: ["academic-years"],
    queryFn: () =>
      api.get<YearRow[]>("/academic-years", { query: { pageSize: 100 } }),
  });
  const yearRows = years.data ?? [];
  const list = usePagedList<ExamRow>("exams", "/exams");

  const can = useCan();
  const drawer = useRecordDrawer<ExamRow>();
  const editing = drawer.editing;
  const remove = useDeleteRecord<ExamRow>({
    path: "/exams",
    invalidate: ["exams", "grades"],
    noun: "Exam",
  });
  const form = useForm<CreateExamInput>({
    resolver: schemaResolver(editing ? updateExamSchema : createExamSchema),
    defaultValues: EMPTY,
    mode: "onTouched",
  });

  // Load the row into the form when the drawer opens for editing.
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const formKey = editing ? editing._id : drawer.open ? "new" : null;
  if (formKey !== loadedFor) {
    setLoadedFor(formKey);
    form.reset(
      editing
        ? {
            ...EMPTY,
            academicYearId: editing.academicYearId,
            name: editing.name,
            startDate: toDateInput(editing.startDate) as unknown as Date,
            endDate: toDateInput(editing.endDate) as unknown as Date,
            maxMarks: editing.maxMarks,
            description: editing.description ?? "",
          }
        : EMPTY
    );
  }

  const mutation = useMutation({
    mutationFn: (input: CreateExamInput) =>
      editing
        ? api.patch(`/exams/${editing._id}`, {
            name: input.name,
            startDate: input.startDate,
            endDate: input.endDate,
            maxMarks: input.maxMarks,
            description: input.description,
          })
        : api.post("/exams", input),
    onSuccess: () => {
      toast.success(editing ? "Exam saved." : "Exam created.");
      void qc.invalidateQueries({ queryKey: ["exams"] });
      drawer.close();
    },
    onError: (err: unknown) =>
      toast.error(
        err instanceof ApiError ? err.message : "Could not save the exam."
      ),
  });

  const columns: Column<ExamRow>[] = [
    ...baseColumns,
    {
      key: "actions",
      header: "",
      render: (r) => (
        <RowActions
          label={r.name}
          actions={[
            {
              label: "Edit",
              icon: Pencil,
              onSelect: () => drawer.openEdit(r),
              hidden: !can("exam:update"),
            },
            {
              label: "Delete",
              icon: Trash2,
              destructive: true,
              onSelect: () => remove.ask(r),
              hidden: !can("exam:delete"),
            },
          ]}
        />
      ),
    },
  ];

  const noYears = yearRows.length === 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-hidden">
      <PageHeader
        title="Exams"
        description="Set up exam events (Term 1, Mid-year, Finals…) per academic year."
      >
        {can("exam:create") ? (
          <Button size="sm" onClick={drawer.openCreate} disabled={noYears}>
            <Plus aria-hidden /> Add exam
          </Button>
        ) : null}
      </PageHeader>

      {noYears ? (
        <div className="bg-warning/5 border-warning/40 rounded-md border px-4 py-3 text-sm">
          Create an{" "}
          <a
            className="font-medium underline-offset-4 hover:underline"
            href="/app/academic-years"
          >
            academic year
          </a>{" "}
          first.
        </div>
      ) : null}

      <FormDrawer
        open={drawer.open && !noYears}
        title={editing ? "Edit exam" : "New exam"}
        description={
          editing
            ? "Changing max marks doesn't rescale marks already entered."
            : "An exam event for one academic year."
        }
        onClose={drawer.close}
      >
        <form
          onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
          className="space-y-4"
          noValidate
        >
          <Field
            label="Academic year"
            htmlFor="academicYearId"
            error={form.formState.errors.academicYearId?.message}
          >
            <Select
              id="academicYearId"
              disabled={Boolean(editing)}
              {...form.register("academicYearId")}
            >
              <option value="">- pick one -</option>
              {yearRows.map((y) => (
                <option key={y._id} value={y._id}>
                  {y.name}
                  {y.isCurrent ? " (current)" : ""}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Name"
            htmlFor="name"
            error={form.formState.errors.name?.message}
          >
            <Input id="name" placeholder="Term 1" {...form.register("name")} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field
              label="Start date"
              htmlFor="startDate"
              error={form.formState.errors.startDate?.message}
            >
              <Input
                id="startDate"
                type="date"
                {...form.register("startDate")}
              />
            </Field>
            <Field
              label="End date"
              htmlFor="endDate"
              error={form.formState.errors.endDate?.message}
            >
              <Input id="endDate" type="date" {...form.register("endDate")} />
            </Field>
            <Field
              label="Max marks"
              htmlFor="maxMarks"
              error={form.formState.errors.maxMarks?.message}
            >
              <Input
                id="maxMarks"
                type="number"
                min={1}
                max={1000}
                placeholder="100"
                {...form.register("maxMarks", { valueAsNumber: true })}
              />
            </Field>
          </div>
          <Field
            label="Description"
            htmlFor="description"
            error={form.formState.errors.description?.message}
          >
            <Input
              id="description"
              placeholder="End of term written exam"
              {...form.register("description")}
            />
          </Field>
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? "Saving…" : "Save"}
          </Button>
        </form>
      </FormDrawer>

      <DataCard className="min-h-0 flex-1 overflow-hidden">
        <SimpleTable
          rows={list.rows}
          columns={columns}
          isLoading={list.isLoading}
          empty={<EmptyState title="No exams yet" />}
        />
        <Pager
          page={list.page}
          totalPages={list.totalPages}
          total={list.total}
          onPage={list.setPage}
        />
      </DataCard>

      <ConfirmDialog
        open={remove.target !== null}
        title={remove.target ? `Delete ${remove.target.name}?` : ""}
        description="Every mark entered for this exam is deleted with it. Remarks stay, without the exam link."
        pending={remove.pending}
        onConfirm={remove.confirm}
        onClose={remove.cancel}
      />
    </div>
  );
}
