"use client";

import { schemaResolver } from "@/lib/form";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  quickSignupSchoolSchema,
  type QuickSignupSchoolInput,
} from "@fluxlearn/validation/schools";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api_client";
import { useAuth } from "@/providers/auth_provider";

const INSTITUTION_OPTIONS = [
  { value: "school", label: "School (K-12)" },
  { value: "college", label: "College / University" },
  { value: "institute", label: "Institute" },
  { value: "coaching", label: "Coaching center" },
] as const;

interface QuickSignupResponse {
  school: { id: string; name: string; status: string };
  owner: { id: string; email: string };
  message: string;
}

interface MySchool {
  id: string;
  name: string;
  type: string;
  status: "pending_approval" | "active" | "suspended" | "rejected";
  createdAt: string;
  rejectedReason: string | null;
  suspendedReason: string | null;
}

const STATUS_LABEL: Record<MySchool["status"], string> = {
  pending_approval: "Pending review",
  active: "Active",
  suspended: "Suspended",
  rejected: "Not approved",
};

export function QuickSchoolForm() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);
  const queryClient = useQueryClient();

  // Gate: only authenticated platform users with no school may register one
  // through this quick flow. Everyone else gets bounced to the right place.
  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/login?next=/onboarding/school" as Route);
      return;
    }
    if (user.role === "super_admin") {
      router.replace("/platform" as Route);
      return;
    }
    if (user.schoolId) {
      router.replace("/app" as Route);
    }
  }, [loading, user, router]);

  const mine = useQuery({
    queryKey: ["my-school"],
    queryFn: () => api.get<MySchool | null>("/schools/mine"),
    enabled: Boolean(user),
  });

  const form = useForm<QuickSignupSchoolInput>({
    resolver: schemaResolver(quickSignupSchoolSchema),
    defaultValues: {
      institutionName: "",
      institutionType: "school",
      address: "",
      contactEmail: user?.email ?? "",
      contactPhone: "",
      expectedStudentCount: 0,
    },
    mode: "onTouched",
  });

  // Once the auth bootstrap finishes, pre-fill the contact email with the
  // signed-in user's address - they can still override.
  useEffect(() => {
    if (user?.email && !form.getValues("contactEmail")) {
      form.setValue("contactEmail", user.email);
    }
  }, [user?.email, form]);

  if (loading || !user || mine.isPending) {
    return (
      <div className="border-border/60 bg-card mx-auto mt-20 max-w-lg rounded-2xl border p-6 text-center">
        <p className="text-muted-foreground text-sm">Loading...</p>
      </div>
    );
  }

  if (mine.isError) {
    return (
      <div className="mx-auto mt-12 max-w-lg px-4 sm:mt-20">
        <div className="border-border/60 bg-card space-y-4 rounded-2xl border p-6 text-center shadow-lg sm:p-8">
          <h1 className="text-2xl font-semibold tracking-tight">
            Could not load your application
          </h1>
          <p className="text-muted-foreground text-sm">
            Check your connection and try again.
          </p>
          <Button
            type="button"
            className="h-11"
            onClick={() => void mine.refetch()}
          >
            Try again
          </Button>
        </div>
      </div>
    );
  }

  const existing = mine.data;
  if (existing && existing.status !== "rejected") {
    return <ApplicationStatus school={existing} email={user.email} />;
  }

  async function onSubmit(values: QuickSignupSchoolInput) {
    setServerError(null);
    try {
      const data = await api.post<QuickSignupResponse>(
        "/schools/quick-signup",
        values
      );
      queryClient.setQueryData<MySchool>(["my-school"], {
        id: data.school.id,
        name: data.school.name,
        type: values.institutionType,
        status: "pending_approval",
        createdAt: new Date().toISOString(),
        rejectedReason: null,
        suspendedReason: null,
      });
      toast.success("Application received.");
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : err instanceof Error && err.message
            ? err.message
            : "Something went wrong. Please try again.";
      setServerError(
        message === "Something went wrong."
          ? "We could not submit the application. Check the school details and try again."
          : message
      );
    }
  }

  return (
    <div className="mx-auto mt-12 max-w-2xl px-4 sm:mt-16">
      <div className="border-border/60 bg-card space-y-6 rounded-2xl border p-6 shadow-lg sm:p-8">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight">
            Register your school
          </h1>
          <p className="text-muted-foreground text-sm">
            Welcome{user.firstName ? `, ${user.firstName}` : ""}. Tell us about
            your institution - a fluxlearn admin will review and approve it.
            You&apos;ll become the school admin once it&apos;s approved.
          </p>
          {existing?.status === "rejected" ? (
            <p className="text-sm">
              Your application for{" "}
              <span className="font-medium">{existing.name}</span> was not
              approved
              {existing.rejectedReason ? `: ${existing.rejectedReason}` : ""}.
              You can submit a new one.
            </p>
          ) : null}
        </div>

        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="space-y-5"
          noValidate
        >
          <Field
            label="Institution name"
            htmlFor="institutionName"
            error={form.formState.errors.institutionName?.message}
          >
            <Input
              id="institutionName"
              autoComplete="organization"
              className="h-11"
              {...form.register("institutionName")}
            />
          </Field>

          <Field
            label="Institution type"
            htmlFor="institutionType"
            error={form.formState.errors.institutionType?.message}
          >
            <Select id="institutionType" {...form.register("institutionType")}>
              {INSTITUTION_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </Field>

          <Field
            label="Address"
            htmlFor="address"
            error={form.formState.errors.address?.message}
          >
            <Input
              id="address"
              autoComplete="street-address"
              className="h-11"
              {...form.register("address")}
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Contact email"
              htmlFor="contactEmail"
              error={form.formState.errors.contactEmail?.message}
            >
              <Input
                id="contactEmail"
                type="email"
                inputMode="email"
                autoComplete="email"
                className="h-11"
                {...form.register("contactEmail")}
              />
            </Field>
            <Field
              label="Contact phone"
              htmlFor="contactPhone"
              error={form.formState.errors.contactPhone?.message}
            >
              <Input
                id="contactPhone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                className="h-11"
                {...form.register("contactPhone")}
              />
            </Field>
          </div>

          <Field
            label="Expected student count"
            htmlFor="expectedStudentCount"
            error={form.formState.errors.expectedStudentCount?.message}
            hint="Approximate - we use this for capacity planning only."
          >
            <Input
              id="expectedStudentCount"
              type="number"
              inputMode="numeric"
              min={0}
              className="h-11"
              {...form.register("expectedStudentCount", {
                valueAsNumber: true,
              })}
            />
          </Field>

          {serverError ? (
            <div
              role="alert"
              className="border-destructive/30 bg-destructive/5 text-destructive rounded-md border px-3 py-2 text-sm"
            >
              {serverError}
            </div>
          ) : null}

          <Button
            type="submit"
            className="h-11 w-full"
            size="lg"
            disabled={form.formState.isSubmitting}
          >
            {form.formState.isSubmitting
              ? "Submitting..."
              : "Submit for review"}
          </Button>
        </form>
      </div>
    </div>
  );
}

function ApplicationStatus({
  school,
  email,
}: {
  school: MySchool;
  email: string;
}) {
  const title =
    school.status === "active"
      ? "Your school is live"
      : school.status === "suspended"
        ? "Your school is suspended"
        : "Application under review";
  const body =
    school.status === "active"
      ? "Your school is approved. Open the app to finish setup."
      : school.status === "suspended"
        ? (school.suspendedReason ??
          "Your school is suspended. Contact support if you need help.")
        : `A fluxlearn admin is reviewing ${school.name}. We'll email ${email} when it's decided.`;

  return (
    <div className="mx-auto mt-12 max-w-lg px-4 sm:mt-20">
      <div className="border-border/60 bg-card space-y-4 rounded-2xl border p-6 shadow-lg sm:p-8">
        <div className="flex items-start justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <span className="border-border bg-muted text-foreground inline-flex shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium">
            {STATUS_LABEL[school.status]}
          </span>
        </div>
        <p className="text-sm font-medium">{school.name}</p>
        <p className="text-muted-foreground text-sm leading-relaxed">{body}</p>
        <p className="text-muted-foreground text-xs">
          Applied on{" "}
          <span className="text-foreground">
            {new Date(school.createdAt).toLocaleDateString()}
          </span>
        </p>
        <div className="flex flex-col gap-2 pt-2 sm:flex-row">
          {school.status === "active" ? (
            <Button asChild className="h-11 w-full">
              <Link href={"/app" as Route}>Open app</Link>
            </Button>
          ) : (
            <Button asChild className="h-11 w-full">
              <Link href={"/welcome" as Route}>Back to dashboard</Link>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
