"use client";

import Link from "next/link";
import type { Route } from "next";
import { Pencil, Plus, Trash2 } from "lucide-react";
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
import { StudentEditor } from "@/components/school/student_form";
import { Can, useCan } from "@/components/permissions/can";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { fullName } from "@/lib/form";
import { useListParams } from "@/lib/use_list_params";
import { useDeleteRecord, useRecordDrawer } from "@/lib/use_records";
import { useClasses, useSections, type StudentRow } from "@/lib/school_data";

const FILTERS = ["q", "class", "section"] as const;

export default function StudentsPage() {
  const can = useCan();
  const params = useListParams(FILTERS);
  const { q, class: classId, section: sectionId } = params.values;
  const classes = useClasses();
  const sections = useSections(classId || undefined, Boolean(classId));
  const list = usePagedList<StudentRow>(
    "students",
    "/students",
    {
      q: q || undefined,
      classId: sectionId ? undefined : classId || undefined,
      sectionId: sectionId || undefined,
    },
    params
  );
  const drawer = useRecordDrawer<StudentRow>();
  const del = useDeleteRecord<StudentRow>({
    path: "/students",
    invalidate: [
      "students",
      "sections",
      "classes",
      "attendance-summary",
      "dashboard-summary",
    ],
    noun: "Student",
  });
  const filtered = Boolean(q || classId || sectionId);

  const columns: Column<StudentRow>[] = [
    {
      key: "name",
      header: "Student",
      render: (r) => (
        <div>
          <Link
            href={`/app/students/${r._id}` as Route}
            className="font-medium underline-offset-4 hover:underline"
          >
            {fullName(r)}
          </Link>
          <p className="text-muted-foreground font-mono text-xs">
            {r.admissionNumber}
          </p>
        </div>
      ),
    },
    {
      key: "class",
      header: "Class",
      render: (r) =>
        r.enrollment ? (
          <span>
            {r.enrollment.classId ? (
              <Link
                href={`/app/classes/${r.enrollment.classId}?section=${r.enrollment.sectionId}`}
                className="underline-offset-4 hover:underline"
              >
                {r.enrollment.className ?? "Class"} ·{" "}
                {r.enrollment.sectionName ?? "—"}
              </Link>
            ) : (
              "—"
            )}
            {r.enrollment.rollNumber ? (
              <span className="text-muted-foreground ml-1.5 text-xs">
                #{r.enrollment.rollNumber}
              </span>
            ) : null}
          </span>
        ) : (
          <span className="bg-warning/15 text-foreground rounded px-1.5 py-0.5 text-xs font-medium">
            Not enrolled
          </span>
        ),
    },
    {
      key: "gender",
      header: "Gender",
      hideOnMobile: true,
      render: (r) => (
        <span className="capitalize">
          {r.gender === "unspecified" ? "—" : r.gender}
        </span>
      ),
    },
    {
      key: "phone",
      header: "Phone",
      render: (r) =>
        r.phone ?? <span className="text-muted-foreground">—</span>,
    },
    {
      key: "actions",
      header: "",
      render: (r) => (
        <RowActions
          label={fullName(r)}
          actions={[
            {
              label: "Edit / change class",
              icon: Pencil,
              onSelect: () => drawer.openEdit(r),
              hidden: !can("student:update"),
            },
            {
              label: "Delete",
              icon: Trash2,
              destructive: true,
              onSelect: () => del.ask(r),
              hidden: !can("student:delete"),
            },
          ]}
        />
      ),
    },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-hidden">
      <PageHeader
        title="Students"
        description="Admissions and class placement for every student at your school."
      >
        <Can permission="student:create">
          <Button size="sm" onClick={drawer.openCreate}>
            <Plus aria-hidden /> Add student
          </Button>
        </Can>
      </PageHeader>

      <FormDrawer
        open={drawer.open}
        title={
          drawer.editing ? `Edit ${fullName(drawer.editing)}` : "New student"
        }
        description={
          drawer.editing
            ? "Update the record or move the student to another class."
            : "Admission record, and optionally the class and section they join."
        }
        onClose={drawer.close}
      >
        <StudentEditor
          key={drawer.editing?._id ?? "new"}
          row={drawer.editing}
          onDone={drawer.close}
        />
      </FormDrawer>

      <ConfirmDialog
        open={Boolean(del.target)}
        title={
          del.target ? `Delete ${fullName(del.target)}?` : "Delete student?"
        }
        description="The student is removed from their class roster and from every list. Past attendance and fee records are kept."
        pending={del.pending}
        onConfirm={del.confirm}
        onClose={del.cancel}
      />

      <DataCard className="min-h-0 flex-1 overflow-hidden">
        <ListToolbar>
          <SearchInput
            value={q}
            onChange={(value) => params.set({ q: value })}
            placeholder="Search name or admission no."
            label="Search students"
          />
          <label htmlFor="class-filter" className="sr-only">
            Class
          </label>
          <Select
            id="class-filter"
            value={classId}
            onChange={(e) => params.set({ class: e.target.value, section: "" })}
            className="sm:w-44"
          >
            <option value="">All classes</option>
            {classes.data.map((c) => (
              <option key={c._id} value={c._id}>
                {c.name}
              </option>
            ))}
          </Select>
          <label htmlFor="section-filter" className="sr-only">
            Section
          </label>
          <Select
            id="section-filter"
            value={sectionId}
            onChange={(e) => params.set({ section: e.target.value })}
            disabled={!classId}
            className="sm:w-40"
          >
            <option value="">All sections</option>
            {sections.data.map((s) => (
              <option key={s._id} value={s._id}>
                Section {s.name}
              </option>
            ))}
          </Select>
          {filtered ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-10"
              onClick={() => params.set({ q: "", class: "", section: "" })}
            >
              Clear filters
            </Button>
          ) : null}
        </ListToolbar>
        <SimpleTable
          rows={list.rows}
          columns={columns}
          isLoading={list.isLoading}
          isError={list.isError}
          onRetry={list.refetch}
          empty={
            filtered ? (
              <EmptyState
                title="No students match"
                description="Try another search, or clear the class filter."
              />
            ) : (
              <EmptyState
                title="No students yet"
                description="Add your first student and place them in a class."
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
