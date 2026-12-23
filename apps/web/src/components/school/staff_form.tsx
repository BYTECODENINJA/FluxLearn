"use client";

import { useForm } from "react-hook-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  createStaffSchema,
  updateStaffSchema,
} from "@fluxlearn/validation/people";
import { api } from "@/lib/api_client";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  applyServerErrors,
  blankToUndefined,
  errorMessage,
  toDateInput,
  schemaResolver,
} from "@/lib/form";

const REFRESH = ["staff", "dashboard-summary"];

export interface StaffRow {
  _id: string;
  employeeId: string;
  firstName: string;
  lastName: string;
  designation: string;
  department: string;
  phone?: string;
  joinedAt?: string | null;
}

interface StaffDetail extends StaffRow {
  dateOfBirth?: string | null;
  address?: string | null;
}

interface StaffFormValues {
  employeeId: string;
  firstName: string;
  lastName: string;
  email: string;
  designation: string;
  department: string;
  phone: string;
  dateOfBirth: string;
  address: string;
  joinedAt: string;
}

export function StaffEditor({
  row,
  onDone,
}: {
  row: StaffRow | null;
  onDone: () => void;
}) {
  const detail = useQuery({
    queryKey: ["staff-member", row?._id],
    queryFn: () => api.get<StaffDetail>(`/staff/${row!._id}`),
    enabled: Boolean(row),
  });
  if (!row) return <StaffForm initial={null} onDone={onDone} />;
  if (detail.isLoading)
    return <p className="text-muted-foreground text-sm">Loading…</p>;
  if (detail.isError || !detail.data) {
    return (
      <div className="space-y-3 text-sm" role="alert">
        <p>This staff member could not be loaded.</p>
        <Button
          size="sm"
          variant="outline"
          onClick={() => void detail.refetch()}
        >
          Try again
        </Button>
      </div>
    );
  }
  return <StaffForm initial={detail.data} onDone={onDone} />;
}

function StaffForm({
  initial,
  onDone,
}: {
  initial: StaffDetail | null;
  onDone: () => void;
}) {
  const qc = useQueryClient();
  const form = useForm<StaffFormValues>({
    resolver: schemaResolver(initial ? updateStaffSchema : createStaffSchema),
    defaultValues: {
      employeeId: initial?.employeeId ?? "",
      firstName: initial?.firstName ?? "",
      lastName: initial?.lastName ?? "",
      email: "",
      designation: initial?.designation ?? "",
      department: initial?.department ?? "",
      phone: initial?.phone ?? "",
      dateOfBirth: toDateInput(initial?.dateOfBirth),
      address: initial?.address ?? "",
      joinedAt: toDateInput(initial?.joinedAt),
    },
    mode: "onTouched",
  });

  const mutation = useMutation({
    mutationFn: (values: StaffFormValues) => {
      if (initial) {
        const { email: _email, ...rest } = values;
        return api.patch(
          `/staff/${initial._id}`,
          updateStaffSchema.parse(rest)
        );
      }
      return api.post("/staff", createStaffSchema.parse(values));
    },
    onSuccess: (_d, values) => {
      toast.success(
        initial
          ? "Staff member updated."
          : values.email
            ? "Staff member added - they'll get an email to set a password."
            : "Staff member added."
      );
      for (const key of REFRESH) void qc.invalidateQueries({ queryKey: [key] });
      if (initial)
        void qc.invalidateQueries({ queryKey: ["staff-member", initial._id] });
      onDone();
    },
    onError: (err: unknown) => {
      const mapped = applyServerErrors(err, form.setError, [
        "employeeId",
        "firstName",
        "lastName",
        "email",
        "designation",
        "department",
        "phone",
        "dateOfBirth",
        "address",
        "joinedAt",
      ]);
      if (!mapped)
        toast.error(errorMessage(err, "Could not save the staff member."));
    },
  });

  const { errors } = form.formState;
  const blank = { setValueAs: blankToUndefined };
  return (
    <form
      onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
      className="space-y-4"
      noValidate
      aria-busy={mutation.isPending}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Employee ID"
          htmlFor="employeeId"
          error={errors.employeeId?.message}
        >
          <Input
            id="employeeId"
            placeholder="STF-014"
            {...form.register("employeeId")}
          />
        </Field>
        {initial ? (
          <Field
            label="Joined (optional)"
            htmlFor="joinedAt"
            error={errors.joinedAt?.message}
          >
            <Input
              id="joinedAt"
              type="date"
              {...form.register("joinedAt", blank)}
            />
          </Field>
        ) : (
          <Field
            label="Email (optional)"
            htmlFor="email"
            error={errors.email?.message}
            hint="With an email they get a staff sign-in and an email to set a password."
          >
            <Input
              id="email"
              type="email"
              autoComplete="off"
              {...form.register("email", blank)}
            />
          </Field>
        )}
        <Field
          label="First name"
          htmlFor="firstName"
          error={errors.firstName?.message}
        >
          <Input
            id="firstName"
            autoComplete="off"
            {...form.register("firstName")}
          />
        </Field>
        <Field
          label="Last name"
          htmlFor="lastName"
          error={errors.lastName?.message}
        >
          <Input
            id="lastName"
            autoComplete="off"
            {...form.register("lastName")}
          />
        </Field>
        <Field
          label="Designation (optional)"
          htmlFor="designation"
          error={errors.designation?.message}
        >
          <Input
            id="designation"
            placeholder="Librarian"
            {...form.register("designation")}
          />
        </Field>
        <Field
          label="Department (optional)"
          htmlFor="department"
          error={errors.department?.message}
        >
          <Input
            id="department"
            placeholder="Library"
            {...form.register("department")}
          />
        </Field>
        <Field
          label="Phone (optional)"
          htmlFor="phone"
          error={errors.phone?.message}
        >
          <Input
            id="phone"
            type="tel"
            inputMode="tel"
            {...form.register("phone", blank)}
          />
        </Field>
        <Field
          label="Date of birth (optional)"
          htmlFor="dateOfBirth"
          error={errors.dateOfBirth?.message}
        >
          <Input
            id="dateOfBirth"
            type="date"
            {...form.register("dateOfBirth", blank)}
          />
        </Field>
      </div>
      {initial ? null : (
        <Field
          label="Joined (optional)"
          htmlFor="joinedAt"
          error={errors.joinedAt?.message}
        >
          <Input
            id="joinedAt"
            type="date"
            className="sm:max-w-56"
            {...form.register("joinedAt", blank)}
          />
        </Field>
      )}
      <Field
        label="Address (optional)"
        htmlFor="address"
        error={errors.address?.message}
      >
        <Input id="address" {...form.register("address", blank)} />
      </Field>
      <Button type="submit" disabled={mutation.isPending}>
        {mutation.isPending
          ? "Saving…"
          : initial
            ? "Save changes"
            : "Add staff member"}
      </Button>
    </form>
  );
}
