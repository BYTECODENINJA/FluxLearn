"use client";

import Link from "next/link";
import type { Route } from "next";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Pencil, Plus, Trash2 } from "lucide-react";
import { api } from "@/lib/api_client";
import { PageHeader } from "@/components/layout/page_header";
import { FormDrawer } from "@/components/layout/form_drawer";
import { ConfirmDialog } from "@/components/layout/confirm_dialog";
import { DataCard, EmptyState } from "@/components/data/data_card";
import { Pager, usePagedList } from "@/components/data/pager";
import { SimpleTable, type Column } from "@/components/data/simple_table";
import { RowActions } from "@/components/data/row_actions";
import { Can, useCan } from "@/components/permissions/can";
import { Button } from "@/components/ui/button";
import { useListParams } from "@/lib/use_list_params";
import { useDeleteRecord, useRecordDrawer } from "@/lib/use_records";
import type { ClassRow, SectionRow } from "@/lib/school_data";
import { SectionForm } from "@/components/school/section_form";

const NO_FILTERS = [] as const;
const REFRESH = ["sections", "classes", "dashboard-summary"];

export default function SectionsPage() {
  const { classId } = useParams<{ classId: string }>();
  const can = useCan();
  const params = useListParams(NO_FILTERS);
  const cls = useQuery({
    queryKey: ["class", classId],
    queryFn: () => api.get<ClassRow>(`/classes/${classId}`),
    enabled: Boolean(classId),
  });
  const list = usePagedList<SectionRow>(
    "sections",
    "/sections",
    { classId },
    params
  );
  const drawer = useRecordDrawer<SectionRow>();
  const del = useDeleteRecord<SectionRow>({
    path: "/sections",
    invalidate: REFRESH,
    noun: "Section",
  });

  const columns: Column<SectionRow>[] = [
    {
      key: "name",
      header: "Section",
      render: (r) => <span className="font-medium">{r.name}</span>,
    },
    {
      key: "teacher",
      header: "Section teacher",
      render: (r) =>
        r.teacher ? (
          r.teacher.name
        ) : (
          <span className="text-muted-foreground">Unassigned</span>
        ),
    },
    {
      key: "capacity",
      header: "Capacity",
      className: "tabular-nums",
      render: (r) => (r.capacity > 0 ? r.capacity : "No limit"),
    },
    {
      key: "enrolled",
      header: "Enrolled",
      className: "tabular-nums",
      render: (r) => r.enrolledCount ?? 0,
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
              hidden: !can("section:update"),
            },
            {
              label: "Delete",
              icon: Trash2,
              destructive: true,
              onSelect: () => del.ask(r),
              hidden: !can("section:delete"),
            },
          ]}
        />
      ),
    },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-hidden">
      <PageHeader
        title={cls.data ? `Sections of ${cls.data.name}` : "Sections"}
        description="Add sections to this class and assign a teacher to each one."
      >
        <Button asChild size="sm" variant="outline">
          <Link href="/app/classes">
            <ArrowLeft aria-hidden /> Back to classes
          </Link>
        </Button>
        <Can permission="section:create">
          <Button size="sm" onClick={drawer.openCreate}>
            <Plus aria-hidden /> Add section
          </Button>
        </Can>
      </PageHeader>

      <FormDrawer
        open={drawer.open}
        title={drawer.editing ? `Edit ${drawer.editing.name}` : "New section"}
        description="Sections hold the enrolled students for this class."
        onClose={drawer.close}
      >
        <SectionForm
          key={drawer.editing?._id ?? "new"}
          classId={classId}
          initial={drawer.editing}
          onDone={drawer.close}
        />
      </FormDrawer>

      <ConfirmDialog
        open={Boolean(del.target)}
        title={`Delete ${del.target?.name ?? "section"}?`}
        description="Students enrolled in this section must be moved first."
        pending={del.pending}
        onConfirm={del.confirm}
        onClose={del.cancel}
      />

      <DataCard className="min-h-0 flex-1 overflow-hidden">
        <SimpleTable
          rows={list.rows}
          columns={columns}
          isLoading={list.isLoading || cls.isLoading}
          isError={list.isError}
          onRetry={list.refetch}
          empty={
            <EmptyState
              title="No sections yet"
              description="Add a section such as A, then enroll students into it."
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
