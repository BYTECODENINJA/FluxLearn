"use client";

import { Controller, useForm } from "react-hook-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  createParentSchema,
  updateParentSchema,
} from "@fluxlearn/validation/people";
import { api } from "@/lib/api_client";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { StudentPicker } from "@/components/school/student_picker";
import {
  applyServerErrors,
  blankToUndefined,
  errorMessage,
  schemaResolver,
} from "@/lib/form";

const REFRESH = ["parents", "students", "dashboard-summary"];

export interface ParentRow {
  _id: string;
  firstName: string;
  lastName: string;
  relation: "father" | "mother" | "guardian" | "other";
  occupation: string;
  phone?: string;
  childIds: string[];
  children?: { _id: string; name: string; admissionNumber: string }[];
}

interface ParentDetail extends ParentRow {
  address?: string | null;
}

interface ParentFormValues {
  firstName: string;
  lastName: string;
  email: string;
  relation: ParentRow["relation"];
  occupation: string;
  phone: string;
  address: string;
  childIds: string[];
}

export function ParentEditor({
  row,
  onDone,
}: {
  row: ParentRow | null;
  onDone: () => void;
}) {
  const detail = useQuery({
    queryKey: ["parent", row?._id],
    queryFn: () => api.get<ParentDetail>(`/parents/${row!._id}`),
    enabled: Boolean(row),
  });
  if (!row) return <ParentForm initial={null} onDone={onDone} />;
  if (detail.isLoading)
    return <p className="text-muted-foreground text-sm">Loading…</p>;
  if (detail.isError || !detail.data) {
    return (
      <div className="space-y-3 text-sm" role="alert">
        <p>This parent could not be loaded.</p>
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
  return (
    <ParentForm
      initial={{ ...detail.data, children: row.children }}
      onDone={onDone}
    />
  );
}

function ParentForm({
  initial,
  onDone,
}: {
  initial: ParentDetail | null;
  onDone: () => void;
}) {
  const qc = useQueryClient();
  const form = useForm<ParentFormValues>({
    resolver: schemaResolver(initial ? updateParentSchema : createParentSchema),
    defaultValues: {
      firstName: initial?.firstName ?? "",
      lastName: initial?.lastName ?? "",
      email: "",
      relation: initial?.relation ?? "guardian",
      occupation: initial?.occupation ?? "",
      phone: initial?.phone ?? "",
      address: initial?.address ?? "",
      childIds: initial?.childIds ?? [],
    },
    mode: "onTouched",
  });

  const mutation = useMutation({
    mutationFn: (values: ParentFormValues) => {
      if (initial) {
        const { email: _email, ...rest } = values;
        return api.patch(
          `/parents/${initial._id}`,
          updateParentSchema.parse(rest)
        );
      }
      return api.post("/parents", createParentSchema.parse(values));
    },
    onSuccess: (_d, values) => {
      toast.success(
        initial
          ? "Parent updated."
          : values.email
            ? "Parent added - they'll get an email to set a password."
            : "Parent added."
      );
      for (const key of REFRESH) void qc.invalidateQueries({ queryKey: [key] });
      if (initial)
        void qc.invalidateQueries({ queryKey: ["parent", initial._id] });
      onDone();
    },
    onError: (err: unknown) => {
      const mapped = applyServerErrors(err, form.setError, [
        "firstName",
        "lastName",
        "email",
        "occupation",
        "phone",
        "address",
      ]);
      if (!mapped) toast.error(errorMessage(err, "Could not save the parent."));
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
          label="Relation"
          htmlFor="relation"
          error={errors.relation?.message}
        >
          <Select id="relation" {...form.register("relation")}>
            <option value="mother">Mother</option>
            <option value="father">Father</option>
            <option value="guardian">Guardian</option>
            <option value="other">Other</option>
          </Select>
        </Field>
        <Field
          label="Occupation (optional)"
          htmlFor="occupation"
          error={errors.occupation?.message}
        >
          <Input id="occupation" {...form.register("occupation")} />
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
        {initial ? null : (
          <Field
            label="Email (optional)"
            htmlFor="email"
            error={errors.email?.message}
            hint="With an email they get a parent sign-in and an email to set a password."
          >
            <Input
              id="email"
              type="email"
              autoComplete="off"
              {...form.register("email", blank)}
            />
          </Field>
        )}
      </div>
      <Field
        label="Address (optional)"
        htmlFor="address"
        error={errors.address?.message}
      >
        <Input id="address" {...form.register("address", blank)} />
      </Field>
      <Field label="Children at this school" htmlFor="children">
        <Controller
          control={form.control}
          name="childIds"
          render={({ field }) => (
            <StudentPicker
              value={field.value}
              onChange={field.onChange}
              known={(initial?.children ?? []).map((c) => ({
                _id: c._id,
                label: c.name,
                hint: c.admissionNumber,
              }))}
            />
          )}
        />
      </Field>
      <Button type="submit" disabled={mutation.isPending}>
        {mutation.isPending
          ? "Saving…"
          : initial
            ? "Save changes"
            : "Add parent"}
      </Button>
    </form>
  );
}
