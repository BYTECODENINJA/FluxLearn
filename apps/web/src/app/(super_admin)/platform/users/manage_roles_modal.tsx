"use client";

import { useState, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, Shield } from "lucide-react";
import { ROLES, PLATFORM_ROLES, type Role } from "@fluxlearn/types/roles";
import type {
  GrantUserRoleInput,
  RevokeUserRoleInput,
} from "@fluxlearn/validation/admin";
import { api, ApiError } from "@/lib/api_client";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface RoleAssignment {
  key: string;
  schoolId: string | null;
  schoolName: string | null;
}

interface SchoolOption {
  _id: string;
  name: string;
  status: string;
}

interface Props {
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    roles: RoleAssignment[];
  };
  onClose: () => void;
}

export function ManageRolesModal({ user, onClose }: Props) {
  const qc = useQueryClient();
  const [pickedRole, setPickedRole] = useState<Role>("user");
  const [pickedSchoolId, setPickedSchoolId] = useState<string>("");

  const needsSchool = !(PLATFORM_ROLES as readonly string[]).includes(
    pickedRole
  );

  // Schools list only needed when granting a tenant role. Lazy-load when the
  // picker switches to a tenant role.
  const schoolsQuery = useQuery({
    queryKey: ["platform-schools-for-roles"],
    queryFn: () =>
      api.get<SchoolOption[]>("/platform/schools", {
        query: { status: "active" },
      }),
    enabled: needsSchool,
  });

  const invalidate = (): void => {
    void qc.invalidateQueries({ queryKey: ["platform-users"] });
  };

  const grant = useMutation({
    mutationFn: (body: GrantUserRoleInput) =>
      api.post(`/platform/users/${user.id}/roles`, body),
    onSuccess: () => {
      toast.success(`Granted ${pickedRole}.`);
      setPickedSchoolId("");
      invalidate();
    },
    onError: (err: unknown) => {
      toast.error(
        err instanceof ApiError ? err.message : "Could not grant role."
      );
    },
  });

  const revoke = useMutation({
    mutationFn: (body: RevokeUserRoleInput) =>
      api.post(`/platform/users/${user.id}/roles/revoke`, body),
    onSuccess: (_data, variables) => {
      toast.success(`Revoked ${variables.role}.`);
      invalidate();
    },
    onError: (err: unknown) => {
      toast.error(
        err instanceof ApiError ? err.message : "Could not revoke role."
      );
    },
  });

  const canSubmit = useMemo(() => {
    if (!pickedRole) return false;
    if (needsSchool && !pickedSchoolId) return false;
    // Block obvious duplicates client-side; API also enforces.
    const dupe = user.roles.some(
      (r) =>
        r.key === pickedRole &&
        (r.schoolId ?? null) === (needsSchool ? pickedSchoolId : null)
    );
    return !dupe;
  }, [pickedRole, pickedSchoolId, needsSchool, user.roles]);

  function onGrant(): void {
    const body: GrantUserRoleInput = needsSchool
      ? { role: pickedRole, schoolId: pickedSchoolId }
      : { role: pickedRole };
    grant.mutate(body);
  }

  return (
    <Dialog open onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Manage roles</DialogTitle>
          <DialogDescription className="truncate">
            {user.firstName} {user.lastName} · {user.email}
          </DialogDescription>
        </DialogHeader>

        <section className="mt-5 space-y-2">
          <h3 className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
            Current roles
          </h3>
          {user.roles.length === 0 ? (
            <p className="text-muted-foreground text-sm">No roles assigned.</p>
          ) : (
            <ul className="space-y-2">
              {user.roles.map((r, i) => (
                <li
                  key={`${r.key}-${r.schoolId ?? "platform"}-${i}`}
                  className="border-border/60 bg-background/40 flex items-center justify-between gap-3 rounded-md border px-3 py-2"
                >
                  <div className="flex items-center gap-2 text-sm">
                    {r.key === "super_admin" ? (
                      <Shield aria-hidden className="text-primary size-4" />
                    ) : null}
                    <span className="font-medium">{r.key}</span>
                    {r.schoolName ? (
                      <span className="text-muted-foreground text-xs">
                        · {r.schoolName}
                      </span>
                    ) : (
                      <span className="text-muted-foreground text-xs">
                        · platform-wide
                      </span>
                    )}
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={revoke.isPending}
                    onClick={() =>
                      revoke.mutate({
                        role: r.key as Role,
                        schoolId: r.schoolId ?? undefined,
                      })
                    }
                    className="text-danger hover:text-danger"
                  >
                    Revoke
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="border-border/60 mt-5 space-y-3 border-t pt-5">
          <h3 className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
            Grant a new role
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Role" htmlFor="role">
              <Select
                id="role"
                value={pickedRole}
                onChange={(e) => {
                  setPickedRole(e.target.value as Role);
                  setPickedSchoolId("");
                }}
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </Select>
            </Field>
            {needsSchool ? (
              <Field
                label="School"
                htmlFor="schoolId"
                hint={schoolsQuery.isLoading ? "Loading schools..." : undefined}
              >
                <Select
                  id="schoolId"
                  value={pickedSchoolId}
                  onChange={(e) => setPickedSchoolId(e.target.value)}
                  disabled={schoolsQuery.isLoading}
                >
                  <option value="">Choose a school...</option>
                  {schoolsQuery.data?.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </Field>
            ) : (
              <div className="text-muted-foreground self-end text-xs">
                Platform-wide — no school needed.
              </div>
            )}
          </div>
          <div className="flex justify-end">
            <Button
              size="sm"
              onClick={onGrant}
              disabled={!canSubmit || grant.isPending}
            >
              <Plus aria-hidden />{" "}
              {grant.isPending ? "Granting..." : "Grant role"}
            </Button>
          </div>
        </section>

        <div className="border-border/60 mt-5 flex justify-end border-t pt-4">
          <Button variant="outline" size="sm" onClick={onClose}>
            Done
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
