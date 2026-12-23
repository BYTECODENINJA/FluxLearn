"use client";

import { Controller, useForm } from "react-hook-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  createTeacherSchema,
  updateTeacherSchema,
} from "@fluxlearn/validation/people";
import { api } from "@/lib/api_client";
import { CheckList } from "@/components/forms/check_list";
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
import { useSubjects, type TeacherRow } from "@/lib/school_data";

const REFRESH = ["teachers", "classes", "sections", "dashboard-summary"];

interface TeacherDetail extends TeacherRow {
  dateOfBirth?: string | null;
  address?: string | null;
}

interface TeacherFormValues {
  employeeId: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  dateOfBirth: string;
  address: string;
  qualification: string;
  subjectIds: string[];
  joinedAt: string;
}

export function TeacherEditor({
  row,
  onDone,
}: {
  row: TeacherRow | null;
  onDone: () => void;
}) {
  const detail = useQuery({
    queryKey: ["teacher", row?._id],
    queryFn: () => api.get<TeacherDetail>(`/teachers/${row!._id}`),
    enabled: Boolean(row),
  });
  if (!row) return <TeacherForm initial={null} onDone={onDone} />;
  if (detail.isLoading)
    return <p className="text-muted-foreground text-sm">Loading...</p>;
  if (detail.isError || !detail.data) {
    return (
      <div className="space-y-3 text-sm" role="alert">
        <p>This teacher could not be loaded.</p>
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
  return <TeacherForm initial={detail.data} onDone={onDone} />;
}

function TeacherForm({
  initial,
  onDone,
}: {
  initial: TeacherDetail | null;
  onDone: () => void;
}) {
  const qc = useQueryClient();
  const subjects = useSubjects();
  const form = useForm<TeacherFormValues>({
    resolver: schemaResolver(
      initial ? updateTeacherSchema : createTeacherSchema
    ),
    defaultValues: {
      employeeId: initial?.employeeId ?? "",
      email: "",
      firstName: initial?.firstName ?? "",
      lastName: initial?.lastName ?? "",
      phone: initial?.phone ?? "",
      dateOfBirth: toDateInput(initial?.dateOfBirth),
      address: initial?.address ?? "",
      qualification: initial?.qualification ?? "",
      subjectIds: initial?.subjectIds ?? [],
      joinedAt: toDateInput(initial?.joinedAt),
    },
    mode: "onTouched",
  });

  const mutation = useMutation({
    mutationFn: (values: TeacherFormValues) => {
      if (initial) {
        // The sign-in email belongs to the user account and is not edited here.
        const { email: _email, ...rest } = values;
        return api.patch(
          `/teachers/${initial._id}`,
          updateTeacherSchema.parse(rest)
        );
      }
      return api.post("/teachers", createTeacherSchema.parse(values));
    },
    onSuccess: () => {
      toast.success(
        initial
          ? "Teacher updated."
          : "Teacher added — they'll get an email to set a password."
      );
      for (const key of REFRESH) void qc.invalidateQueries({ queryKey: [key] });
      if (initial)
        void qc.invalidateQueries({ queryKey: ["teacher", initial._id] });
      onDone();
    },
    onError: (err: unknown) => {
      const mapped = applyServerErrors(err, form.setError, [
        "employeeId",
        "email",
        "firstName",
        "lastName",
        "phone",
        "dateOfBirth",
        "address",
        "qualification",
        "joinedAt",
      ]);
      if (!mapped)
        toast.error(errorMessage(err, "Could not save the teacher."));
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
            placeholder="TCH-014"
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
            label="Email"
            htmlFor="email"
            error={errors.email?.message}
            hint="They sign in with this. A set-password link is sent here."
          >
            <Input
              id="email"
              type="email"
              autoComplete="off"
              {...form.register("email")}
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
      <Field
        label="Qualification (optional)"
        htmlFor="qualification"
        error={errors.qualification?.message}
      >
        <Input
          id="qualification"
          placeholder="B.Ed, M.Sc Mathematics"
          {...form.register("qualification")}
        />
      </Field>
      <Field label="Subjects they teach" htmlFor="subjectIds">
        <Controller
          control={form.control}
          name="subjectIds"
          render={({ field }) => (
            <CheckList
              id="subjectIds"
              options={subjects.data.map((s) => ({
                value: s._id,
                label: s.name,
                hint: s.code,
              }))}
              value={field.value}
              onChange={field.onChange}
              emptyText="No subjects yet — add them on the Subjects page."
              filterPlaceholder="Filter subjects"
            />
          )}
        />
      </Field>
      <Button type="submit" disabled={mutation.isPending}>
        {mutation.isPending
          ? "Saving..."
          : initial
            ? "Save changes"
            : "Add teacher"}
      </Button>
    </form>
  );
}
