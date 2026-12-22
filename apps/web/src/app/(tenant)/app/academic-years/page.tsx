"use client";

import { useForm } from "react-hook-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CalendarCheck2, Pencil, Plus, Trash2 } from "lucide-react";
import {
  createAcademicYearSchema,
  updateAcademicYearSchema,
} from "@fluxlearn/validation/academics";
import { api } from "@/lib/api_client";
import { Pager, usePagedList } from "@/components/data/pager";
import { FormDrawer } from "@/components/layout/form_drawer";
import { PageHeader } from "@/components/layout/page_header";
import { ConfirmDialog } from "@/components/layout/confirm_dialog";
import { DataCard, EmptyState } from "@/components/data/data_card";
import { SimpleTable, type Column } from "@/components/data/simple_table";
import { RowActions } from "@/components/data/row_actions";
import { Can, useCan } from "@/components/permissions/can";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  applyServerErrors,
  errorMessage,
  toDateInput,
  schemaResolver,
} from "@/lib/form";
import { formatDate } from "@/lib/format";
import { useListParams } from "@/lib/use_list_params";
import { useDeleteRecord, useRecordDrawer } from "@/lib/use_records";
import type { AcademicYearRow } from "@/lib/school_data";

const NO_FILTERS = [] as const;
const REFRESH = ["academic-years", "classes", "dashboard-summary"];

export default function AcademicYearsPage() {
  const qc = useQueryClient();
  const can = useCan();
  const params = useListParams(NO_FILTERS);
  const list = usePagedList<AcademicYearRow>(
    "academic-years",
    "/academic-years",
    undefined,
    params
  );
  const drawer = useRecordDrawer<AcademicYearRow>();
  const del = useDeleteRecord<AcademicYearRow>({
    path: "/academic-years",
    invalidate: REFRESH,
    noun: "Academic year",
  });

  const makeCurrent = useMutation({
    mutationFn: (row: AcademicYearRow) =>
      api.patch(`/academic-years/${row._id}`, { isCurrent: true }),
    onSuccess: (_d, row) => {
      toast.success(`${row.name} is now the current year.`);
      for (const key of REFRESH) void qc.invalidateQueries({ queryKey: [key] });
    },
    onError: (err: unknown) =>
      toast.error(errorMessage(err, "Could not change the current year.")),
  });

  const columns: Column<AcademicYearRow>[] = [
    {
      key: "name",
      header: "Name",
      render: (r) => (
        <span className="font-medium">
          {r.name}
          {r.isCurrent ? (
            <span className="bg-primary/10 text-primary ml-2 rounded px-1.5 py-0.5 text-xs font-medium">
              current
            </span>
          ) : null}
        </span>
      ),
    },
    { key: "start", header: "Starts", render: (r) => formatDate(r.startDate) },
    { key: "end", header: "Ends", render: (r) => formatDate(r.endDate) },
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
              hidden: !can("academic_year:update"),
            },
            {
              label: "Make current",
              icon: CalendarCheck2,
              onSelect: () => makeCurrent.mutate(r),
              hidden: r.isCurrent || !can("academic_year:update"),
            },
            {
              label: "Delete",
              icon: Trash2,
              destructive: true,
              onSelect: () => del.ask(r),
              hidden: !can("academic_year:delete"),
            },
          ]}
        />
      ),
    },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-hidden">
      <PageHeader
        title="Academic years"
        description="Each academic year groups your classes, sections, and enrollments. Mark one as current."
      >
        <Can permission="academic_year:create">
          <Button size="sm" onClick={drawer.openCreate}>
            <Plus aria-hidden /> Add academic year
          </Button>
        </Can>
      </PageHeader>

      <FormDrawer
        open={drawer.open}
        title={
          drawer.editing ? `Edit ${drawer.editing.name}` : "New academic year"
        }
        description="Groups classes, sections, and enrollments."
        onClose={drawer.close}
      >
        <AcademicYearForm
          key={drawer.editing?._id ?? "new"}
          initial={drawer.editing}
          onDone={drawer.close}
        />
      </FormDrawer>

      <ConfirmDialog
        open={Boolean(del.target)}
        title={`Delete ${del.target?.name ?? "academic year"}?`}
        description="Only years without classes can be deleted. This cannot be undone from the app."
        pending={del.pending}
        onConfirm={del.confirm}
        onClose={del.cancel}
      />

      <DataCard className="min-h-0 flex-1 overflow-hidden">
        <SimpleTable
          rows={list.rows}
          columns={columns}
          isLoading={list.isLoading}
          isError={list.isError}
          onRetry={list.refetch}
          empty={
            <EmptyState
              title="No academic years yet"
              description="Add one to start configuring classes, sections, and enrollments."
            />
          }
        />
        <Pager
          page={list.page}
          totalPages={list.totalPages}
          total={list.total}
          onPage={list.setPage}
        />
      </DataCard>
    </div>
  );
}

interface YearFormValues {
  name: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
}

function AcademicYearForm({
  initial,
  onDone,
}: {
  initial: AcademicYearRow | null;
  onDone: () => void;
}) {
  const qc = useQueryClient();
  const form = useForm<YearFormValues>({
    resolver: schemaResolver(
      initial ? updateAcademicYearSchema : createAcademicYearSchema
    ),
    defaultValues: {
      name: initial?.name ?? "",
      startDate: toDateInput(initial?.startDate),
      endDate: toDateInput(initial?.endDate),
      isCurrent: initial?.isCurrent ?? false,
    },
    mode: "onTouched",
  });

  const mutation = useMutation({
    // Re-parse with the shared schema for typed output (dates coerced).
    mutationFn: (values: YearFormValues) =>
      initial
        ? api.patch(
            `/academic-years/${initial._id}`,
            updateAcademicYearSchema.parse(values)
          )
        : api.post("/academic-years", createAcademicYearSchema.parse(values)),
    onSuccess: () => {
      toast.success(
        initial ? "Academic year updated." : "Academic year created."
      );
      for (const key of REFRESH) void qc.invalidateQueries({ queryKey: [key] });
      onDone();
    },
    onError: (err: unknown) => {
      if (
        !applyServerErrors(err, form.setError, ["name", "startDate", "endDate"])
      ) {
        toast.error(errorMessage(err, "Could not save the academic year."));
      }
    },
  });

  const { errors } = form.formState;
  return (
    <form
      onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
      className="space-y-4"
      noValidate
      aria-busy={mutation.isPending}
    >
      <Field label="Name" htmlFor="name" error={errors.name?.message}>
        <Input id="name" placeholder="2026-2027" {...form.register("name")} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Start date"
          htmlFor="startDate"
          error={errors.startDate?.message}
        >
          <Input id="startDate" type="date" {...form.register("startDate")} />
        </Field>
        <Field
          label="End date"
          htmlFor="endDate"
          error={errors.endDate?.message}
        >
          <Input id="endDate" type="date" {...form.register("endDate")} />
        </Field>
      </div>
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <Checkbox {...form.register("isCurrent")} />
        Make this the current academic year
      </label>
      <Button type="submit" disabled={mutation.isPending}>
        {mutation.isPending
          ? "Saving..."
          : initial
            ? "Save changes"
            : "Create academic year"}
      </Button>
    </form>
  );
}
