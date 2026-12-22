"use client";

import { useForm } from "react-hook-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  createSectionSchema,
  updateSectionSchema,
} from "@fluxlearn/validation/academics";
import { api } from "@/lib/api_client";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import {
  applyServerErrors,
  blankToUndefined,
  errorMessage,
  fullName,
  schemaResolver,
} from "@/lib/form";
import { useTeachers, type SectionRow } from "@/lib/school_data";

const REFRESH = [
  "sections",
  "classes",
  "teachers",
  "attendance-summary",
  "dashboard-summary",
];

interface SectionFormValues {
  classId: string;
  name: string;
  capacity: number;
  teacherId?: string;
}

export function SectionForm({
  classId,
  initial,
  onDone,
}: {
  classId: string;
  initial: SectionRow | null;
  onDone: () => void;
}) {
  const qc = useQueryClient();
  const teachers = useTeachers();
  const form = useForm<SectionFormValues>({
    resolver: schemaResolver(
      initial ? updateSectionSchema : createSectionSchema
    ),
    defaultValues: {
      classId,
      name: initial?.name ?? "",
      capacity: initial?.capacity ?? 40,
      teacherId: initial?.teacherId ?? "",
    },
    mode: "onTouched",
  });

  const mutation = useMutation({
    mutationFn: (values: SectionFormValues) => {
      if (initial) {
        const { classId: _classId, ...rest } = values;
        return api.patch(
          `/sections/${initial._id}`,
          updateSectionSchema.parse({
            ...rest,
            teacherId: rest.teacherId || null,
          })
        );
      }
      return api.post(
        "/sections",
        createSectionSchema.parse({
          ...values,
          teacherId: values.teacherId || undefined,
        })
      );
    },
    onSuccess: () => {
      toast.success(initial ? "Section updated." : "Section created.");
      for (const key of REFRESH) void qc.invalidateQueries({ queryKey: [key] });
      onDone();
    },
    onError: (err: unknown) => {
      if (
        !applyServerErrors(err, form.setError, [
          "name",
          "capacity",
          "teacherId",
        ])
      ) {
        toast.error(errorMessage(err, "Could not save the section."));
      }
    },
  });

  const { errors } = form.formState;
  return (
    <form
      onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
      className="space-y-4"
      noValidate
      aria-busy={mutation.isPending}
    >
      <input type="hidden" {...form.register("classId")} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" htmlFor="section-name" error={errors.name?.message}>
          <Input id="section-name" placeholder="A" {...form.register("name")} />
        </Field>
        <Field
          label="Capacity"
          htmlFor="capacity"
          error={errors.capacity?.message}
          hint="0 means no limit."
        >
          <Input
            id="capacity"
            type="number"
            inputMode="numeric"
            min={0}
            {...form.register("capacity", { valueAsNumber: true })}
          />
        </Field>
      </div>
      <Field
        label="Section teacher (optional)"
        htmlFor="teacherId"
        error={errors.teacherId?.message}
        hint="They can take attendance and enter grades for this section."
      >
        {/* "No section teacher" is "" -> undefined to the schema, so it stays optional. */}
        <Select
          id="teacherId"
          {...form.register("teacherId", { setValueAs: blankToUndefined })}
        >
          <option value="">No section teacher</option>
          {teachers.data.map((t) => (
            <option key={t._id} value={t._id}>
              {fullName(t)} ({t.employeeId})
            </option>
          ))}
        </Select>
      </Field>
      <Button type="submit" disabled={mutation.isPending}>
        {mutation.isPending
          ? "Saving..."
          : initial
            ? "Save changes"
            : "Create section"}
      </Button>
    </form>
  );
}
