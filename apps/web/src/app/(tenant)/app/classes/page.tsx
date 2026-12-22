"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FolderOpen, Pencil, Plus, Trash2 } from "lucide-react";
import { FormDrawer } from "@/components/layout/form_drawer";
import { PageHeader } from "@/components/layout/page_header";
import { ConfirmDialog } from "@/components/layout/confirm_dialog";
import { DataCard, EmptyState } from "@/components/data/data_card";
import { Pager, usePagedList } from "@/components/data/pager";
import {
  ListToolbar,
  SimpleTable,
  type Column,
} from "@/components/data/simple_table";
import { RowActions } from "@/components/data/row_actions";
import { Can, useCan } from "@/components/permissions/can";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { useListParams } from "@/lib/use_list_params";
import { useDeleteRecord, useRecordDrawer } from "@/lib/use_records";
import { useAcademicYears, type ClassRow } from "@/lib/school_data";
import { ClassForm } from "@/components/school/class_form";

const FILTERS = ["year"] as const;
const REFRESH = ["classes", "sections", "teachers", "dashboard-summary"];

export default function ClassesPage() {
  const router = useRouter();
  const can = useCan();
  const years = useAcademicYears();
  const params = useListParams(FILTERS);
  const { year } = params.values;
  const list = usePagedList<ClassRow>(
    "classes",
    "/classes",
    { academicYearId: year || undefined },
    params
  );
  const drawer = useRecordDrawer<ClassRow>();
  const del = useDeleteRecord<ClassRow>({
    path: "/classes",
    invalidate: REFRESH,
    noun: "Class",
  });

  const noYears = !years.isLoading && years.data.length === 0;

  const columns: Column<ClassRow>[] = [
    {
      key: "name",
      header: "Class",
      render: (r) => (
        <div>
          <Link
            href={`/app/classes/${r._id}`}
            className="font-medium underline-offset-4 hover:underline"
          >
            {r.name}
          </Link>
          {r.description ? (
            <p className="text-muted-foreground line-clamp-1 text-xs">
              {r.description}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: "year",
      header: "Year",
      render: (r) =>
        r.academicYear?.name ?? (
          <span className="text-muted-foreground">—</span>
        ),
    },
    {
      key: "teacher",
      header: "Class teacher",
      render: (r) =>
        r.classTeacher ? (
          r.classTeacher.name
        ) : (
          <span className="text-muted-foreground">Unassigned</span>
        ),
    },
    {
      key: "sections",
      header: "Sections",
      className: "tabular-nums",
      render: (r) => r.sectionCount ?? "—",
    },
    {
      key: "students",
      header: "Students",
      className: "tabular-nums",
      render: (r) => r.studentCount ?? "—",
    },
    {
      key: "actions",
      header: "",
      render: (r) => (
        <RowActions
          label={r.name}
          actions={[
            {
              label: "Open sections",
              icon: FolderOpen,
              onSelect: () => router.push(`/app/classes/${r._id}`),
            },
            {
              label: "Edit",
              icon: Pencil,
              onSelect: () => drawer.openEdit(r),
              hidden: !can("class:update"),
            },
            {
              label: "Delete",
              icon: Trash2,
              destructive: true,
              onSelect: () => del.ask(r),
              hidden: !can("class:delete"),
            },
          ]}
        />
      ),
    },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-hidden">
      <PageHeader
        title="Classes & sections"
        description="Each class belongs to one academic year. Open a class to add its sections and enroll students."
      >
        <Can permission="class:create">
          <Button size="sm" onClick={drawer.openCreate} disabled={noYears}>
            <Plus aria-hidden /> Add class
          </Button>
        </Can>
      </PageHeader>

      {noYears ? (
        <div className="border-warning/40 bg-warning/10 rounded-xl border px-4 py-3 text-sm">
          Create an{" "}
          <Link
            className="font-medium underline-offset-4 hover:underline"
            href="/app/academic-years"
          >
            academic year
          </Link>{" "}
          first — every class belongs to one.
        </div>
      ) : null}

      <FormDrawer
        open={drawer.open && !noYears}
        title={drawer.editing ? `Edit ${drawer.editing.name}` : "New class"}
        description="A class belongs to one academic year. Sections are added inside it."
        onClose={drawer.close}
      >
        <ClassForm
          key={drawer.editing?._id ?? "new"}
          initial={drawer.editing}
          onDone={drawer.close}
        />
      </FormDrawer>

      <ConfirmDialog
        open={Boolean(del.target)}
        title={`Delete ${del.target?.name ?? "class"}?`}
        description="Only classes without sections can be deleted. Delete its sections first."
        pending={del.pending}
        onConfirm={del.confirm}
        onClose={del.cancel}
      />

      <DataCard className="min-h-0 flex-1 overflow-hidden">
        <ListToolbar>
          <label htmlFor="year-filter" className="sr-only">
            Academic year
          </label>
          <Select
            id="year-filter"
            value={year}
            onChange={(e) => params.set({ year: e.target.value })}
            className="sm:w-56"
          >
            <option value="">All academic years</option>
            {years.data.map((y) => (
              <option key={y._id} value={y._id}>
                {y.name}
                {y.isCurrent ? " (current)" : ""}
              </option>
            ))}
          </Select>
        </ListToolbar>
        <SimpleTable
          rows={list.rows}
          columns={columns}
          isLoading={list.isLoading}
          isError={list.isError}
          onRetry={list.refetch}
          empty={
            <EmptyState
              title="No classes yet"
              description="Add your first class, such as Grade 1, then open it to add sections."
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
