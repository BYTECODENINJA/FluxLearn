"use client";

import { useForm } from "react-hook-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Laptop, LogOut, ShieldCheck } from "lucide-react";
import {
  changeMyPasswordSchema,
  updateMyProfileSchema,
} from "@fluxlearn/validation/me";
import { api } from "@/lib/api_client";
import { useMyProfile } from "@/lib/me_data";
import { applyServerErrors, errorMessage, schemaResolver } from "@/lib/form";
import { formatDate } from "@/lib/format";
import { useAuth } from "@/providers/auth_provider";
import { PageHeader } from "@/components/layout/page_header";
import { DataCard, EmptyState } from "@/components/data/data_card";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password_input";
import { PasswordStrength } from "@/components/ui/password_strength";

const ROLE_LABEL: Record<string, string> = {
  school_admin: "School admin",
  principal: "Principal",
  vice_principal: "Vice principal",
  teacher: "Teacher",
  accountant: "Accountant",
  student: "Student",
  parent: "Parent",
  staff: "Staff",
  super_admin: "Super admin",
  user: "Member",
};

export default function ProfilePage() {
  const q = useMyProfile();
  return (
    <div className="space-y-6">
      <PageHeader
        title="My profile"
        description="Your account, password and signed-in devices."
      />
      {q.isLoading ? (
        <div
          className="bg-card h-64 animate-pulse rounded-2xl border"
          aria-busy="true"
        />
      ) : q.isError || !q.data ? (
        <DataCard>
          <EmptyState
            title="Your profile could not be loaded."
            action={
              <Button
                size="sm"
                variant="outline"
                onClick={() => void q.refetch()}
              >
                Try again
              </Button>
            }
          />
        </DataCard>
      ) : (
        <div className="grid gap-6 xl:grid-cols-2">
          <DetailsCard profile={q.data} />
          <PasswordCard hasPassword={q.data.hasPassword} />
          <SessionsCard />
        </div>
      )}
    </div>
  );
}

interface DetailsValues {
  firstName: string;
  lastName: string;
  phone: string;
}

function DetailsCard({
  profile,
}: {
  profile: NonNullable<ReturnType<typeof useMyProfile>["data"]>;
}) {
  const qc = useQueryClient();
  const { refresh } = useAuth();
  const form = useForm<DetailsValues>({
    resolver: schemaResolver(updateMyProfileSchema),
    defaultValues: {
      firstName: profile.firstName,
      lastName: profile.lastName,
      phone: profile.phone ?? "",
    },
  });
  const save = useMutation({
    mutationFn: (values: DetailsValues) => api.patch("/me/profile", values),
    onSuccess: async () => {
      toast.success("Profile saved.");
      await qc.invalidateQueries({ queryKey: ["me", "profile"] });
      await refresh();
      form.reset(form.getValues());
    },
    onError: (err) => {
      if (
        !applyServerErrors(err, form.setError, [
          "firstName",
          "lastName",
          "phone",
        ])
      ) {
        toast.error(errorMessage(err, "Could not save your profile."));
      }
    },
  });
  const e = form.formState.errors;

  return (
    <DataCard
      title="Account"
      description="How your name appears across the school."
    >
      <form
        className="grid gap-4 p-5 sm:grid-cols-2"
        onSubmit={form.handleSubmit((v) => save.mutate(v))}
        noValidate
      >
        <Field
          label="First name"
          htmlFor="firstName"
          error={e.firstName?.message}
        >
          <Input
            id="firstName"
            autoComplete="given-name"
            {...form.register("firstName")}
          />
        </Field>
        <Field label="Last name" htmlFor="lastName" error={e.lastName?.message}>
          <Input
            id="lastName"
            autoComplete="family-name"
            {...form.register("lastName")}
          />
        </Field>
        <Field
          label="Phone"
          htmlFor="phone"
          error={e.phone?.message}
          hint="Stored encrypted. Leave empty to remove."
        >
          <Input
            id="phone"
            type="tel"
            autoComplete="tel"
            {...form.register("phone")}
          />
        </Field>
        <Field
          label="Email"
          htmlFor="email"
          hint={profile.emailVerifiedAt ? "Verified" : "Not verified yet"}
        >
          <Input id="email" value={profile.email} readOnly disabled />
        </Field>
        <dl className="text-muted-foreground grid gap-1 text-sm sm:col-span-2">
          <div className="flex gap-2">
            <dt>Role:</dt>
            <dd className="text-foreground">
              {ROLE_LABEL[profile.role] ?? profile.role}
            </dd>
          </div>
          {profile.school ? (
            <div className="flex gap-2">
              <dt>School:</dt>
              <dd className="text-foreground">{profile.school.name}</dd>
            </div>
          ) : null}
          <div className="flex gap-2">
            <dt>Member since:</dt>
            <dd className="text-foreground">{formatDate(profile.createdAt)}</dd>
          </div>
        </dl>
        <div className="sm:col-span-2">
          <Button
            type="submit"
            disabled={save.isPending || !form.formState.isDirty}
          >
            {save.isPending ? "Saving..." : "Save changes"}
          </Button>
        </div>
      </form>
    </DataCard>
  );
}

interface PasswordValues {
  currentPassword: string;
  newPassword: string;
}

function PasswordCard({ hasPassword }: { hasPassword: boolean }) {
  const qc = useQueryClient();
  const form = useForm<PasswordValues>({
    resolver: schemaResolver(changeMyPasswordSchema),
    defaultValues: { currentPassword: "", newPassword: "" },
  });
  const change = useMutation({
    mutationFn: (v: PasswordValues) =>
      api.post<{ otherSessionsRevoked: number }>("/me/password", {
        ...(hasPassword ? { currentPassword: v.currentPassword } : {}),
        newPassword: v.newPassword,
      }),
    onSuccess: (data) => {
      toast.success(
        data.otherSessionsRevoked > 0
          ? `Password changed. Signed out of ${data.otherSessionsRevoked} other device${data.otherSessionsRevoked === 1 ? "" : "s"}.`
          : "Password changed."
      );
      form.reset();
      void qc.invalidateQueries({ queryKey: ["me"] });
    },
    onError: (err) => {
      if (
        !applyServerErrors(err, form.setError, [
          "currentPassword",
          "newPassword",
        ])
      ) {
        toast.error(errorMessage(err, "Could not change your password."));
      }
    },
  });
  const e = form.formState.errors;
  const next = form.watch("newPassword");

  return (
    <DataCard
      title={hasPassword ? "Change password" : "Set a password"}
      description={
        hasPassword
          ? "Other devices are signed out when you change it."
          : "You sign in with Google today. A password lets you sign in with email too."
      }
    >
      <form
        className="space-y-4 p-5"
        onSubmit={form.handleSubmit((v) => change.mutate(v))}
        noValidate
      >
        {hasPassword ? (
          <Field
            label="Current password"
            htmlFor="currentPassword"
            error={e.currentPassword?.message}
          >
            <PasswordInput
              id="currentPassword"
              autoComplete="current-password"
              {...form.register("currentPassword")}
            />
          </Field>
        ) : null}
        <Field
          label="New password"
          htmlFor="newPassword"
          error={e.newPassword?.message}
        >
          <PasswordInput
            id="newPassword"
            autoComplete="new-password"
            {...form.register("newPassword")}
          />
        </Field>
        <PasswordStrength value={next} hideWhenEmpty />
        <Button type="submit" disabled={change.isPending}>
          <ShieldCheck />{" "}
          {change.isPending
            ? "Saving..."
            : hasPassword
              ? "Change password"
              : "Set password"}
        </Button>
      </form>
    </DataCard>
  );
}
interface SessionRow {
  _id: string;
  ip: string | null;
  userAgent: string | null;
  lastActiveAt: string;
  expiresAt: string;
  current: boolean;
}

function deviceName(ua: string | null): string {
  if (!ua) return "Unknown device";
  const browser = /Edg\//u.test(ua)
    ? "Edge"
    : /Chrome\//u.test(ua)
      ? "Chrome"
      : /Firefox\//u.test(ua)
        ? "Firefox"
        : /Safari\//u.test(ua)
          ? "Safari"
          : "Browser";
  const os = /iPhone|iPad/u.test(ua)
    ? "iOS"
    : /Android/u.test(ua)
      ? "Android"
      : /Mac OS X/u.test(ua)
        ? "macOS"
        : /Windows/u.test(ua)
          ? "Windows"
          : /Linux/u.test(ua)
            ? "Linux"
            : "";
  return os ? `${browser} on ${os}` : browser;
}

function SessionsCard() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["me", "sessions"],
    queryFn: () => api.get<SessionRow[]>("/me/sessions"),
  });
  const revoke = useMutation({
    mutationFn: (id: string) => api.delete(`/me/sessions/${id}`),
    onSuccess: () => {
      toast.success("Device signed out.");
      void qc.invalidateQueries({ queryKey: ["me", "sessions"] });
    },
    onError: (err) =>
      toast.error(errorMessage(err, "Could not sign that device out.")),
  });
  const revokeOthers = useMutation({
    mutationFn: () =>
      api.post<{ revoked: number }>("/me/sessions/revoke-others"),
    onSuccess: (d) => {
      toast.success(
        d.revoked > 0
          ? `Signed out of ${d.revoked} device${d.revoked === 1 ? "" : "s"}.`
          : "No other devices were signed in."
      );
      void qc.invalidateQueries({ queryKey: ["me", "sessions"] });
    },
    onError: (err) =>
      toast.error(errorMessage(err, "Could not sign other devices out.")),
  });
  const others = (q.data ?? []).filter((s) => !s.current).length;

  return (
    <DataCard
      title="Signed-in devices"
      description="Where your account is signed in right now."
      className="xl:col-span-2"
    >
      {q.isLoading ? (
        <div className="space-y-3 p-5" aria-busy="true">
          {[0, 1].map((i) => (
            <div key={i} className="bg-muted h-12 animate-pulse rounded-lg" />
          ))}
        </div>
      ) : q.isError ? (
        <EmptyState
          title="Devices could not be loaded."
          action={
            <Button
              size="sm"
              variant="outline"
              onClick={() => void q.refetch()}
            >
              Try again
            </Button>
          }
        />
      ) : (
        <>
          <ul className="divide-y">
            {(q.data ?? []).map((s) => (
              <li
                key={s._id}
                className="flex flex-wrap items-center gap-3 px-5 py-3"
              >
                <Laptop
                  className="text-muted-foreground size-5 shrink-0"
                  aria-hidden
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">
                    {deviceName(s.userAgent)}
                    {s.current ? (
                      <span className="text-success ml-2 text-xs">
                        This device
                      </span>
                    ) : null}
                  </span>
                  <span className="text-muted-foreground text-xs">
                    {s.ip ?? "Unknown IP"} · last active{" "}
                    {formatDate(s.lastActiveAt)}
                  </span>
                </span>
                {!s.current ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => revoke.mutate(s._id)}
                    disabled={revoke.isPending}
                  >
                    <LogOut /> Sign out
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
          <div className="border-t p-5">
            <Button
              variant="outline"
              onClick={() => revokeOthers.mutate()}
              disabled={revokeOthers.isPending || others === 0}
            >
              Sign out of all other devices
            </Button>
          </div>
        </>
      )}
    </DataCard>
  );
}
