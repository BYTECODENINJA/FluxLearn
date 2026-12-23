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
import { StaffEditor, type StaffRow } from "@/components/school/staff_form";
import { Can, useCan } from "@/components/permissions/can";
import { Button } from "@/components/ui/button";
import { fullName } from "@/lib/form";
import { useListParams } from "@/lib/use_list_params";
import { useDeleteRecord, useRecordDrawer } from "@/lib/use_records";

const FILTERS = ["q"] as const;

export default function StaffPage() {
  const can = useCan();
  const params = useListParams(FILTERS);
  const { q } = params.values;
  const list = usePagedList<StaffRow>(
    "staff",
    "/staff",
    { q: q || undefined },
    params
  );
  const drawer = useRecordDrawer<StaffRow>();
  const del = useDeleteRecord<StaffRow>({
    path: "/staff",
    invalidate: ["staff", "dashboard-summary"],
    noun: "Staff member",
  });

  const columns: Column<StaffRow>[] = [
    {
      key: "name",
      header: "Staff member",
      render: (r) => (
        <div>
          <Link
            href={`/app/staff/${r._id}` as Route}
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
      key: "role",
      header: "Designation",
      render: (r) =>
        r.designation || r.department ? (
          <div>
            <p>{r.designation || "—"}</p>
            {r.department ? (
              <p className="text-muted-foreground text-xs">{r.department}</p>
            ) : null}
          </div>
        ) : (
          <span className="text-muted-foreground">—</span>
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
              label: "Edit",
              icon: Pencil,
              onSelect: () => drawer.openEdit(r),
              hidden: !can("staff:update"),
            },
            {
              label: "Delete",
              icon: Trash2,
              destructive: true,
              onSelect: () => del.ask(r),
              hidden: !can("staff:delete"),
            },
          ]}
        />
      ),
    },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-hidden">
      <PageHeader
        title="Staff"
        description="Non-teaching staff - office, library, transport, and support."
      >
        <Can permission="staff:create">
          <Button size="sm" onClick={drawer.openCreate}>
            <Plus aria-hidden /> Add staff member
          </Button>
        </Can>
      </PageHeader>

      <FormDrawer
        open={drawer.open}
        title={
          drawer.editing
            ? `Edit ${fullName(drawer.editing)}`
            : "New staff member"
        }
        description="Phone, date of birth, and address are stored encrypted."
        onClose={drawer.close}
      >
        <StaffEditor
          key={drawer.editing?._id ?? "new"}
          row={drawer.editing}
          onDone={drawer.close}
        />
      </FormDrawer>

      <ConfirmDialog
        open={Boolean(del.target)}
        title={
          del.target
            ? `Delete ${fullName(del.target)}?`
            : "Delete staff member?"
        }
        description="They are removed from staff lists and can no longer sign in to this school."
        pending={del.pending}
        onConfirm={del.confirm}
        onClose={del.cancel}
      />

      <DataCard className="min-h-0 flex-1 overflow-hidden">
        <ListToolbar>
          <SearchInput
            value={q}
            onChange={(value) => params.set({ q: value })}
            placeholder="Search name, ID or department"
            label="Search staff"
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
                title="No staff match"
                description={`Nothing found for "${q}".`}
              />
            ) : (
              <EmptyState
                title="No staff yet"
                description="Add non-teaching staff to track their attendance and payroll."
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
