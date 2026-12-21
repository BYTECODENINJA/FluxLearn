"use client";

import { schemaResolver } from "@/lib/form";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useForm } from "react-hook-form";
import {
  Plus,
  MoreHorizontal,
  Shield,
  ShieldOff,
  Search,
  KeyRound,
} from "lucide-react";
import {
  invitePlatformUserSchema,
  type InvitePlatformUserInput,
} from "@fluxlearn/validation/admin";
import { api, ApiError } from "@/lib/api_client";
import { ManageRolesModal } from "./manage_roles_modal";
import { PageHeader } from "@/components/layout/page_header";
import { DataCard, EmptyState } from "@/components/data/data_card";
import { SimpleTable, type Column } from "@/components/data/simple_table";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown_menu";

interface UserRow {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  isActive: boolean;
  isPlatformUser: boolean;
  emailVerifiedAt: string | null;
  createdAt: string;
  roles: { key: string; schoolId: string | null; schoolName: string | null }[];
}

interface UserListResponse {
  rows: UserRow[];
  total: number;
  page: number;
  pageSize: number;
}

export function PlatformUsersClient() {
  const [tab, setTab] = useState<"super-admins" | "all">("super-admins");
  const [inviteOpen, setInviteOpen] = useState(false);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users"
        description="Manage super-admins and inspect every account on the platform."
      >
        <Button size="sm" onClick={() => setInviteOpen(true)}>
          <Plus /> Invite super admin
        </Button>
      </PageHeader>

      <Tabs
        defaultValue="super-admins"
        value={tab}
        onValueChange={(v) => setTab(v as typeof tab)}
      >
        <TabsList aria-label="User scope" className="sm:max-w-xs">
          <TabsTrigger value="super-admins">Super admins</TabsTrigger>
          <TabsTrigger value="all">All users</TabsTrigger>
        </TabsList>
        <TabsContent value="super-admins">
          <UsersTable scope="platform" />
        </TabsContent>
        <TabsContent value="all">
          <UsersTable scope="all" />
        </TabsContent>
      </Tabs>

      {inviteOpen ? <InviteModal onClose={() => setInviteOpen(false)} /> : null}
    </div>
  );
}

function UsersTable({ scope }: { scope: "platform" | "all" }) {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"all" | "active" | "inactive">("all");
  const [page, setPage] = useState(1);
  const [rolesFor, setRolesFor] = useState<UserRow | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["platform-users", scope, status, search, page],
    queryFn: () =>
      api.get<UserListResponse>("/platform/users", {
        query: {
          scope,
          status,
          search: search || undefined,
          page,
          pageSize: 25,
        },
      }),
  });

  const suspend = useMutation({
    mutationFn: (id: string) => api.post(`/platform/users/${id}/suspend`, {}),
    onSuccess: () => {
      toast.success("User suspended.");
      void qc.invalidateQueries({ queryKey: ["platform-users"] });
    },
    onError: (err: unknown) =>
      toast.error(err instanceof ApiError ? err.message : "Could not suspend."),
  });

  const reactivate = useMutation({
    mutationFn: (id: string) => api.post(`/platform/users/${id}/reactivate`),
    onSuccess: () => {
      toast.success("User reactivated.");
      void qc.invalidateQueries({ queryKey: ["platform-users"] });
    },
    onError: (err: unknown) =>
      toast.error(
        err instanceof ApiError ? err.message : "Could not reactivate."
      ),
  });

  const rows = data?.rows.map((r) => ({ ...r, _id: r.id })) ?? [];

  const cols: Column<UserRow & { _id: string }>[] = [
    {
      key: "name",
      header: "Name",
      render: (r) => (
        <div className="flex flex-col">
          <span className="font-medium">
            {r.firstName} {r.lastName}
          </span>
          <span className="text-muted-foreground text-xs">{r.email}</span>
        </div>
      ),
    },
    {
      key: "roles",
      header: "Roles",
      render: (r) =>
        r.roles.length ? (
          <div className="flex flex-wrap gap-1">
            {r.roles.map((role, i) => (
              <span
                key={i}
                className="bg-muted text-muted-foreground inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs"
              >
                {role.key === "super_admin" ? (
                  <Shield className="size-3" />
                ) : null}
                {role.key}
                {role.schoolName ? (
                  <span className="text-muted-foreground/70">
                    · {role.schoolName}
                  </span>
                ) : null}
              </span>
            ))}
          </div>
        ) : (
          <span className="text-muted-foreground text-xs">—</span>
        ),
    },
    {
      key: "status",
      header: "Status",
      render: (r) => (
        <span
          className={`rounded px-2 py-0.5 text-xs ${r.isActive ? "text-success bg-[var(--success)]/15" : "bg-muted text-muted-foreground"}`}
        >
          {r.isActive ? "Active" : "Suspended"}
        </span>
      ),
    },
    {
      key: "joined",
      header: "Joined",
      render: (r) => (
        <span className="text-muted-foreground text-xs">
          {new Date(r.createdAt).toLocaleDateString()}
        </span>
      ),
    },
    {
      key: "actions",
      header: "",
      render: (r) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Open actions">
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>{r.email}</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => setRolesFor(r)}>
              <KeyRound /> Manage roles
            </DropdownMenuItem>
            {r.isActive ? (
              <DropdownMenuItem
                onSelect={() => suspend.mutate(r.id)}
                disabled={suspend.isPending}
                className="text-danger focus:text-danger"
              >
                <ShieldOff /> Suspend
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem
                onSelect={() => reactivate.mutate(r.id)}
                disabled={reactivate.isPending}
              >
                <Shield /> Reactivate
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-sm flex-1">
          <Search
            aria-hidden
            className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2"
          />
          <Input
            placeholder="Search email or name..."
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            className="pl-9"
          />
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm">
              {status === "all"
                ? "All statuses"
                : status === "active"
                  ? "Active only"
                  : "Suspended only"}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => setStatus("all")}>
              All statuses
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setStatus("active")}>
              Active only
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setStatus("inactive")}>
              Suspended only
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <DataCard>
        <SimpleTable
          rows={rows}
          columns={cols}
          isLoading={isLoading}
          empty={
            <EmptyState
              title={
                scope === "platform"
                  ? "No super admins"
                  : "No users match this filter"
              }
              description={
                scope === "platform"
                  ? "Invite a super admin to share platform-level access."
                  : undefined
              }
            />
          }
        />
      </DataCard>
      {data && data.total > data.pageSize ? (
        <div className="text-muted-foreground flex items-center justify-between text-xs">
          <span>
            Page {data.page} of {Math.ceil(data.total / data.pageSize)} ·{" "}
            {data.total} users
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= Math.ceil(data.total / data.pageSize)}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      ) : null}
      {rolesFor ? (
        <ManageRolesModal
          user={data?.rows.find((r) => r.id === rolesFor.id) ?? rolesFor}
          onClose={() => setRolesFor(null)}
        />
      ) : null}
    </div>
  );
}

function InviteModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const form = useForm({
    resolver: schemaResolver(invitePlatformUserSchema),
    defaultValues: { email: "", firstName: "", lastName: "" },
    mode: "onTouched",
  });
  const mutation = useMutation({
    mutationFn: (values: InvitePlatformUserInput) =>
      api.post<{ id: string; email: string }>("/platform/users/invite", values),
    onSuccess: (data) => {
      toast.success(`Invite sent to ${data.email}.`);
      void qc.invalidateQueries({ queryKey: ["platform-users"] });
      onClose();
    },
    onError: (err: unknown) =>
      toast.error(err instanceof ApiError ? err.message : "Could not invite."),
  });

  return (
    <Dialog
      open
      onOpenChange={(next) =>
        next || mutation.isPending ? undefined : onClose()
      }
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Invite a super admin</DialogTitle>
          <DialogDescription>
            They&apos;ll receive an email with a link to set their password.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              label="First name"
              htmlFor="firstName"
              error={form.formState.errors.firstName?.message}
            >
              <Input
                id="firstName"
                autoComplete="given-name"
                {...form.register("firstName")}
              />
            </Field>
            <Field
              label="Last name"
              htmlFor="lastName"
              error={form.formState.errors.lastName?.message}
            >
              <Input
                id="lastName"
                autoComplete="family-name"
                {...form.register("lastName")}
              />
            </Field>
          </div>
          <Field
            label="Email"
            htmlFor="email"
            error={form.formState.errors.email?.message}
          >
            <Input id="email" type="email" {...form.register("email")} />
          </Field>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={mutation.isPending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Sending..." : "Send invite"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
