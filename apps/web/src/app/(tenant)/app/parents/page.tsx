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
import { ParentEditor, type ParentRow } from "@/components/school/parent_form";
import { Can, useCan } from "@/components/permissions/can";
import { Button } from "@/components/ui/button";
import { fullName } from "@/lib/form";
import { useListParams } from "@/lib/use_list_params";
import { useDeleteRecord, useRecordDrawer } from "@/lib/use_records";

const FILTERS = ["q"] as const;

export default function ParentsPage() {
  const can = useCan();
  const params = useListParams(FILTERS);
  const { q } = params.values;
  const list = usePagedList<ParentRow>(
    "parents",
    "/parents",
    { q: q || undefined },
    params
  );
  const drawer = useRecordDrawer<ParentRow>();
  const del = useDeleteRecord<ParentRow>({
    path: "/parents",
    invalidate: ["parents", "students", "dashboard-summary"],
    noun: "Parent",
  });

  const columns: Column<ParentRow>[] = [
    {
      key: "name",
      header: "Parent",
      render: (r) => (
        <div>
          <Link
            href={`/app/parents/${r._id}` as Route}
            className="font-medium underline-offset-4 hover:underline"
          >
            {fullName(r)}
          </Link>
          <p className="text-muted-foreground text-xs capitalize">
            {r.relation}
          </p>
        </div>
      ),
    },
    {
      key: "children",
      header: "Children",
      render: (r) =>
        r.children && r.children.length > 0 ? (
          <span className="line-clamp-2">
            {r.children.map((c) => c.name).join(", ")}
          </span>
        ) : r.childIds.length > 0 ? (
          `${r.childIds.length} linked`
        ) : (
          <span className="text-muted-foreground">None linked</span>
        ),
    },
    {
      key: "occupation",
      header: "Occupation",
      hideOnMobile: true,
      render: (r) =>
        r.occupation || <span className="text-muted-foreground">—</span>,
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
              label: "Edit / link children",
              icon: Pencil,
              onSelect: () => drawer.openEdit(r),
              hidden: !can("parent:update"),
            },
            {
              label: "Delete",
              icon: Trash2,
              destructive: true,
              onSelect: () => del.ask(r),
              hidden: !can("parent:delete"),
            },
          ]}
        />
      ),
    },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-hidden">
      <PageHeader
        title="Parents"
        description="Parents and guardians, linked to their children at your school."
      >
        <Can permission="parent:create">
          <Button size="sm" onClick={drawer.openCreate}>
            <Plus aria-hidden /> Add parent
          </Button>
        </Can>
      </PageHeader>

      <FormDrawer
        open={drawer.open}
        title={
          drawer.editing ? `Edit ${fullName(drawer.editing)}` : "New parent"
        }
        description="Contact details and the children they are responsible for."
        onClose={drawer.close}
      >
        <ParentEditor
          key={drawer.editing?._id ?? "new"}
          row={drawer.editing}
          onDone={drawer.close}
        />
      </FormDrawer>

      <ConfirmDialog
        open={Boolean(del.target)}
        title={
          del.target ? `Delete ${fullName(del.target)}?` : "Delete parent?"
        }
        description="They are unlinked from their children and can no longer sign in to this school."
        pending={del.pending}
        onConfirm={del.confirm}
        onClose={del.cancel}
      />

      <DataCard className="min-h-0 flex-1 overflow-hidden">
        <ListToolbar>
          <SearchInput
            value={q}
            onChange={(value) => params.set({ q: value })}
            placeholder="Search by name"
            label="Search parents"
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
                title="No parents match"
                description={`Nothing found for "${q}".`}
              />
            ) : (
              <EmptyState
                title="No parents yet"
                description="Add a parent or guardian and link them to their children."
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
