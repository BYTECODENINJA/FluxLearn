"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, X } from "lucide-react";
import {
  TENANT_ASSIGNABLE_ROLES,
  type TenantAssignableRole,
} from "@fluxlearn/validation/admin";
import { TENANT_ROLES } from "@fluxlearn/types/roles";
import { api } from "@/lib/api_client";
import { errorMessage } from "@/lib/form";
import { formatDate } from "@/lib/format";
import { useListParams } from "@/lib/use_list_params";
import { PageHeader } from "@/components/layout/page_header";
import { DataCard, EmptyState } from "@/components/data/data_card";
import { SimpleTable, type Column } from "@/components/data/simple_table";
import { Pager } from "@/components/data/pager";
import { SearchInput } from "@/components/data/search_input";
import { ConfirmDialog } from "@/components/layout/confirm_dialog";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";

const ROLE_LABEL: Record<string, string> = {
  school_admin: "School admin",
  principal: "Principal",
  vice_principal: "Vice principal",
  teacher: "Teacher",
  accountant: "Accountant",
  student: "Student",
  parent: "Parent",
  staff: "Staff",
};

interface Member {
  _id: string;
  email: string;
  firstName: string;
  lastName: string;
  isActive: boolean;
  lastLoginAt: string | null;
  roles: string[];
  isOwner: boolean;
  isYou: boolean;
}

const KEYS = ["q", "role"] as const;

export default function MembersPage() {
  const url = useListParams(KEYS);
  const qc = useQueryClient();
  const [revoking, setRevoking] = useState<{
    member: Member;
    role: TenantAssignableRole;
  } | null>(null);
  const q = useQuery({
    queryKey: ["members", url.values, url.page],
    queryFn: () =>
      api.getPage<Member[]>("/members", {
        page: url.page,
        pageSize: 25,
        q: url.values.q || undefined,
        role: url.values.role || undefined,
      }),
  });
  const grant = useMutation({
    mutationFn: ({ id, role }: { id: string; role: TenantAssignableRole }) =>
      api.post(`/members/${id}/roles`, { role }),
    onSuccess: () => {
      toast.success("Role added.");
      void qc.invalidateQueries({ queryKey: ["members"] });
    },
    onError: (err) =>
      toast.error(errorMessage(err, "The role could not be added.")),
  });
  const revoke = useMutation({
    mutationFn: ({ id, role }: { id: string; role: TenantAssignableRole }) =>
      api.delete(`/members/${id}/roles/${role}`),
    onSuccess: () => {
      toast.success("Role removed.");
      setRevoking(null);
      void qc.invalidateQueries({ queryKey: ["members"] });
    },
    onError: (err) =>
      toast.error(errorMessage(err, "The role could not be removed.")),
  });

  const columns: Column<Member>[] = [
    {
      key: "name",
      header: "Member",
      render: (m) => (
        <span>
          <span className="font-medium">
            {m.firstName} {m.lastName}
            {m.isYou ? (
              <span className="text-muted-foreground ml-1 text-xs">(you)</span>
            ) : null}
          </span>
          <span className="text-muted-foreground block text-xs">{m.email}</span>
        </span>
      ),
    },
    {
      key: "roles",
      header: "Roles",
      render: (m) => (
        <ul className="flex flex-wrap gap-1.5">
          {m.roles.map((r) => {
            const removable =
              (TENANT_ASSIGNABLE_ROLES as readonly string[]).includes(r) &&
              m.roles.length > 1;
            return (
              <li
                key={r}
                className="bg-muted inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium"
              >
                {ROLE_LABEL[r] ?? r}
                {r === "school_admin" && m.isOwner ? (
                  <span className="text-muted-foreground">· owner</span>
                ) : null}
                {removable ? (
                  <button
                    type="button"
                    className="hover:text-destructive -mr-1 grid size-5 place-items-center rounded"
                    aria-label={`Remove ${ROLE_LABEL[r]} from ${m.firstName}`}
                    onClick={() =>
                      setRevoking({
                        member: m,
                        role: r as TenantAssignableRole,
                      })
                    }
                  >
                    <X className="size-3" />
                  </button>
                ) : null}
              </li>
            );
          })}
        </ul>
      ),
    },
    {
      key: "last",
      header: "Last sign-in",
      render: (m) => (m.lastLoginAt ? formatDate(m.lastLoginAt) : "Never"),
      hideOnMobile: true,
    },
    {
      key: "add",
      header: "Add role",
      render: (m) => {
        const options = TENANT_ASSIGNABLE_ROLES.filter(
          (r) => !m.roles.includes(r)
        );
        if (options.length === 0)
          return (
            <span className="text-muted-foreground text-xs">
              All staff roles held
            </span>
          );
        return (
          <AddRole
            options={options}
            pending={grant.isPending}
            label={`Add a role for ${m.firstName}`}
            onAdd={(role) => grant.mutate({ id: m._id, role })}
          />
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Members & roles"
        description="Everyone with a sign-in at this school. Give staff the principal, vice principal or accountant role here."
      />
      <DataCard>
        <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center">
          <SearchInput
            value={url.values.q}
            onChange={(v) => url.set({ q: v, role: url.values.role })}
            placeholder="Search name or email"
          />
          <div className="sm:w-48">
            <Select
              aria-label="Filter by role"
              value={url.values.role}
              onChange={(e) =>
                url.set({ q: url.values.q, role: e.target.value })
              }
            >
              <option value="">All roles</option>
              {TENANT_ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABEL[r]}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <SimpleTable
          rows={q.data?.items}
          columns={columns}
          isLoading={q.isLoading}
          isError={q.isError}
          onRetry={() => void q.refetch()}
          empty={<EmptyState title="No members match" />}
        />
        {q.data ? (
          <Pager
            page={q.data.page}
            totalPages={q.data.totalPages}
            total={q.data.total}
            onPage={url.setPage}
          />
        ) : null}
      </DataCard>
      <p className="text-muted-foreground text-xs">
        Teachers, students, parents and staff get their sign-in from the People
        pages. The school admin role moves only through Settings → Transfer
        admin role.
      </p>
      <ConfirmDialog
        open={revoking !== null}
        title={
          revoking
            ? `Remove ${ROLE_LABEL[revoking.role]} from ${revoking.member.firstName}?`
            : ""
        }
        description="They keep their other roles at this school."
        confirmLabel="Remove role"
        pendingLabel="Removing…"
        pending={revoke.isPending}
        onConfirm={() =>
          revoking &&
          revoke.mutate({ id: revoking.member._id, role: revoking.role })
        }
        onClose={() => setRevoking(null)}
      />
    </div>
  );
}

function AddRole({
  options,
  onAdd,
  pending,
  label,
}: {
  options: TenantAssignableRole[];
  onAdd: (role: TenantAssignableRole) => void;
  pending: boolean;
  label: string;
}) {
  const [role, setRole] = useState<TenantAssignableRole>(options[0]!);
  const value = options.includes(role) ? role : options[0]!;
  return (
    <div className="flex items-center gap-2">
      <div className="w-40">
        <Select
          aria-label={label}
          value={value}
          onChange={(e) => setRole(e.target.value as TenantAssignableRole)}
        >
          {options.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABEL[r]}
            </option>
          ))}
        </Select>
      </div>
      <Button
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={() => onAdd(value)}
      >
        <Plus /> Add
      </Button>
    </div>
  );
}
