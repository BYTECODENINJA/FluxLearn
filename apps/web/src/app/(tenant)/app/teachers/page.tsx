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
import { TeacherEditor } from "@/components/school/teacher_form";
import { Can, useCan } from "@/components/permissions/can";
import { Button } from "@/components/ui/button";
import { fullName } from "@/lib/form";
import { useListParams } from "@/lib/use_list_params";
import { useDeleteRecord, useRecordDrawer } from "@/lib/use_records";
import { useSubjects, type TeacherRow } from "@/lib/school_data";

const FILTERS = ["q"] as const;

export default function TeachersPage() {
  const can = useCan();
  const params = useListParams(FILTERS);
  const { q } = params.values;
  const subjects = useSubjects();
  const subjectName = new Map(subjects.data.map((s) => [s._id, s.name]));
  const list = usePagedList<TeacherRow>(
    "teachers",
    "/teachers",
    { q: q || undefined },
    params
  );
  const drawer = useRecordDrawer<TeacherRow>();
  const del = useDeleteRecord<TeacherRow>({
    path: "/teachers",
    invalidate: ["teachers", "classes", "sections", "dashboard-summary"],
    noun: "Teacher",
  });

  const columns: Column<TeacherRow>[] = [
    {
      key: "name",
      header: "Teacher",
      render: (r) => (
        <div>
          <Link
            href={`/app/teachers/${r._id}` as Route}
            className="font-medium underline-offset-4 hover:underline"
          >
            {fullName(r)}
          </Link>
          <p className="text-muted-foreground font-mono text-xs">
            {r.employeeId}
          </p>
        </div>
      ),
    },
    {
      key: "subjects",
      header: "Subjects",
      render: (r) => {
        const names = (r.subjectIds ?? [])
          .map((id) => subjectName.get(id))
          .filter(Boolean);
        return names.length > 0 ? (
          <span className="line-clamp-2">{names.join(", ")}</span>
        ) : (
          <span className="text-muted-foreground">—</span>
        );
      },
    },
    {
      key: "assignments",
      header: "Leads",
      render: (r) => {
        const a = r.assignments;
        const parts = [
          ...(a?.classes ?? []).map((c) => `${c} (class teacher)`),
          ...(a?.sections ?? []),
        ];
        return parts.length > 0 ? (
          <span className="line-clamp-2">{parts.join(", ")}</span>
        ) : (
          <span className="text-muted-foreground">Not assigned</span>
        );
      },
    },
    {
      key: "phone",
      header: "Phone",
      hideOnMobile: true,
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
              label: "Edit",
              icon: Pencil,
              onSelect: () => drawer.openEdit(r),
              hidden: !can("teacher:update"),
            },
            {
              label: "Delete",
              icon: Trash2,
              destructive: true,
              onSelect: () => del.ask(r),
              hidden: !can("teacher:delete"),
            },
          ]}
        />
      ),
    },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-hidden">
      <PageHeader
        title="Teachers"
        description="Teaching staff, the subjects they teach, and the classes they lead. Assign them from a class or section."
      >
        <Can permission="teacher:create">
          <Button size="sm" onClick={drawer.openCreate}>
            <Plus aria-hidden /> Add teacher
          </Button>
        </Can>
      </PageHeader>

      <FormDrawer
        open={drawer.open}
        title={
          drawer.editing ? `Edit ${fullName(drawer.editing)}` : "New teacher"
        }
        description={
          drawer.editing
            ? "Profile and subjects. Class and section assignments are made on the class page."
            : "Creates their sign-in and emails a link to set a password."
        }
        onClose={drawer.close}
      >
        <TeacherEditor
          key={drawer.editing?._id ?? "new"}
          row={drawer.editing}
          onDone={drawer.close}
        />
      </FormDrawer>

      <ConfirmDialog
        open={Boolean(del.target)}
        title={
          del.target ? `Delete ${fullName(del.target)}?` : "Delete teacher?"
        }
        description="They are removed as class or section teacher wherever assigned, and can no longer sign in to this school."
        pending={del.pending}
        onConfirm={del.confirm}
        onClose={del.cancel}
      />

      <DataCard className="min-h-0 flex-1 overflow-hidden">
        <ListToolbar>
          <SearchInput
            value={q}
            onChange={(value) => params.set({ q: value })}
            placeholder="Search name or employee ID"
            label="Search teachers"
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
                title="No teachers match"
                description={`Nothing found for "${q}".`}
              />
            ) : (
              <EmptyState
                title="No teachers yet"
                description="Add your teaching staff. Each one gets their own sign-in."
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
