"use client";

import { useForm } from "react-hook-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Pencil, Plus, Trash2 } from "lucide-react";
import {
  createSubjectSchema,
  updateSubjectSchema,
} from "@fluxlearn/validation/academics";
import { api } from "@/lib/api_client";
import { Pager, usePagedList } from "@/components/data/pager";
import { FormDrawer } from "@/components/layout/form_drawer";
import { PageHeader } from "@/components/layout/page_header";
import { ConfirmDialog } from "@/components/layout/confirm_dialog";
import { DataCard, EmptyState } from "@/components/data/data_card";
import {
  ListToolbar,
  SimpleTable,
  type Column,
} from "@/components/data/simple_table";
import { RowActions } from "@/components/data/row_actions";
import { SearchInput } from "@/components/data/search_input";
import { Can, useCan } from "@/components/permissions/can";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { applyServerErrors, errorMessage, schemaResolver } from "@/lib/form";
import { useListParams } from "@/lib/use_list_params";
import { useDeleteRecord, useRecordDrawer } from "@/lib/use_records";
import type { SubjectRow } from "@/lib/school_data";

const FILTERS = ["q"] as const;
const REFRESH = ["subjects", "teachers", "classes"];

export default function SubjectsPage() {
  const can = useCan();
  const params = useListParams(FILTERS);
  const { q } = params.values;
  const list = usePagedList<SubjectRow>(
    "subjects",
    "/subjects",
    { q: q || undefined },
    params
  );
  const drawer = useRecordDrawer<SubjectRow>();
  const del = useDeleteRecord<SubjectRow>({
    path: "/subjects",
    invalidate: REFRESH,
    noun: "Subject",
  });

  const columns: Column<SubjectRow>[] = [
    {
      key: "name",
      header: "Subject",
      render: (r) => (
        <div>
          <p className="font-medium">{r.name}</p>
          <p className="text-muted-foreground font-mono text-xs">{r.code}</p>
        </div>
      ),
    },
    {
      key: "description",
      header: "Description",
      render: (r) => (
        <span className="text-muted-foreground">{r.description || "—"}</span>
      ),
    },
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
              hidden: !can("subject:update"),
            },
            {
              label: "Delete",
              icon: Trash2,
              destructive: true,
              onSelect: () => del.ask(r),
              hidden: !can("subject:delete"),
            },
          ]}
        />
      ),
    },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-hidden">
      <PageHeader
        title="Subjects"
        description="The subjects taught at your school. Assign them to classes and teachers."
      >
        <Can permission="subject:create">
          <Button size="sm" onClick={drawer.openCreate}>
            <Plus aria-hidden /> Add subject
          </Button>
        </Can>
      </PageHeader>

      <FormDrawer
        open={drawer.open}
        title={drawer.editing ? `Edit ${drawer.editing.name}` : "New subject"}
        description="Name and a short code used on report cards."
        onClose={drawer.close}
      >
        <SubjectForm
          key={drawer.editing?._id ?? "new"}
          initial={drawer.editing}
          onDone={drawer.close}
        />
      </FormDrawer>

      <ConfirmDialog
        open={Boolean(del.target)}
        title={`Delete ${del.target?.name ?? "subject"}?`}
        description="It is removed from every class and teacher that lists it."
        pending={del.pending}
        onConfirm={del.confirm}
        onClose={del.cancel}
      />

      <DataCard className="min-h-0 flex-1 overflow-hidden">
        <ListToolbar>
          <SearchInput
            value={q}
            onChange={(value) => params.set({ q: value })}
            placeholder="Search name or code"
            label="Search subjects"
          />
        </ListToolbar>
        <SimpleTable
          rows={list.rows}
          columns={columns}
          isLoading={list.isLoading}
          isError={list.isError}
          onRetry={list.refetch}
          empty={
            q ? (
              <EmptyState
                title="No subjects match"
                description={`Nothing found for "${q}".`}
              />
            ) : (
              <EmptyState
                title="No subjects yet"
                description="Add the subjects your school teaches, like Mathematics or English."
              />
            )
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

interface SubjectFormValues {
  name: string;
  code: string;
  description: string;
}

function SubjectForm({
  initial,
  onDone,
}: {
  initial: SubjectRow | null;
  onDone: () => void;
}) {
  const qc = useQueryClient();
  const form = useForm<SubjectFormValues>({
    resolver: schemaResolver(
      initial ? updateSubjectSchema : createSubjectSchema
    ),
    defaultValues: {
      name: initial?.name ?? "",
      code: initial?.code ?? "",
      description: initial?.description ?? "",
    },
    mode: "onTouched",
  });

  const mutation = useMutation({
    mutationFn: (values: SubjectFormValues) =>
      initial
        ? api.patch(
            `/subjects/${initial._id}`,
            updateSubjectSchema.parse(values)
          )
        : api.post("/subjects", createSubjectSchema.parse(values)),
    onSuccess: () => {
      toast.success(initial ? "Subject updated." : "Subject created.");
      for (const key of REFRESH) void qc.invalidateQueries({ queryKey: [key] });
      onDone();
    },
    onError: (err: unknown) => {
      if (
        !applyServerErrors(err, form.setError, ["name", "code", "description"])
      ) {
        toast.error(errorMessage(err, "Could not save the subject."));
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
      <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
        <Field label="Name" htmlFor="name" error={errors.name?.message}>
          <Input
            id="name"
            placeholder="Mathematics"
            {...form.register("name")}
          />
        </Field>
        <Field label="Code" htmlFor="code" error={errors.code?.message}>
          <Input
            id="code"
            placeholder="MATH"
            className="font-mono"
            {...form.register("code")}
          />
        </Field>
      </div>
      <Field
        label="Description (optional)"
        htmlFor="description"
        error={errors.description?.message}
      >
        <Input
          id="description"
          placeholder="Core mathematics"
          {...form.register("description")}
        />
      </Field>
      <Button type="submit" disabled={mutation.isPending}>
        {mutation.isPending
          ? "Saving..."
          : initial
            ? "Save changes"
            : "Create subject"}
      </Button>
    </form>
  );
}
