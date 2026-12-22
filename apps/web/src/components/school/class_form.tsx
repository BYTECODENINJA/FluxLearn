"use client";

import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  createClassSchema,
  updateClassSchema,
} from "@fluxlearn/validation/academics";
import { api } from "@/lib/api_client";
import { CheckList } from "@/components/forms/check_list";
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
import {
  currentYear,
  useAcademicYears,
  useSubjects,
  useTeachers,
  type ClassRow,
} from "@/lib/school_data";

const REFRESH = ["classes", "sections", "teachers", "dashboard-summary"];

interface ClassFormValues {
  academicYearId: string;
  name: string;
  description: string;
  classTeacherId?: string;
  subjectIds: string[];
}

export function ClassForm({
  initial,
  onDone,
}: {
  initial: ClassRow | null;
  onDone: () => void;
}) {
  const qc = useQueryClient();
  const years = useAcademicYears();
  const teachers = useTeachers();
  const subjects = useSubjects();
  const form = useForm<ClassFormValues>({
    resolver: schemaResolver(initial ? updateClassSchema : createClassSchema),
    defaultValues: {
      academicYearId:
        initial?.academicYearId ?? currentYear(years.data)?._id ?? "",
      name: initial?.name ?? "",
      description: initial?.description ?? "",
      classTeacherId: initial?.classTeacherId ?? "",
      subjectIds: initial?.subjectIds ?? [],
    },
    mode: "onTouched",
  });

  // A new class defaults to the current year once the years have loaded.
  const defaultYear = currentYear(years.data)?._id;
  useEffect(() => {
    if (!initial && defaultYear && !form.getValues("academicYearId")) {
      form.setValue("academicYearId", defaultYear);
    }
  }, [initial, defaultYear, form]);

  const mutation = useMutation({
    mutationFn: (values: ClassFormValues) => {
      if (initial) {
        // "" from the picker means "no class teacher" -> null clears it.
        return api.patch(
          `/classes/${initial._id}`,
          updateClassSchema.parse({
            ...values,
            classTeacherId: values.classTeacherId || null,
          })
        );
      }
      return api.post(
        "/classes",
        createClassSchema.parse({
          ...values,
          classTeacherId: values.classTeacherId || undefined,
        })
      );
    },
    onSuccess: () => {
      toast.success(initial ? "Class updated." : "Class created.");
      for (const key of REFRESH) void qc.invalidateQueries({ queryKey: [key] });
      if (initial)
        void qc.invalidateQueries({ queryKey: ["class", initial._id] });
      onDone();
    },
    onError: (err: unknown) => {
      const fields = [
        "academicYearId",
        "name",
        "description",
        "classTeacherId",
      ] as const;
      if (!applyServerErrors(err, form.setError, fields)) {
        toast.error(errorMessage(err, "Could not save the class."));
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
      <Field
        label="Academic year"
        htmlFor="academicYearId"
        error={errors.academicYearId?.message}
      >
        <Select id="academicYearId" {...form.register("academicYearId")}>
          <option value="">Pick a year</option>
          {years.data.map((y) => (
            <option key={y._id} value={y._id}>
              {y.name}
              {y.isCurrent ? " (current)" : ""}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Name" htmlFor="name" error={errors.name?.message}>
        <Input id="name" placeholder="Grade 9" {...form.register("name")} />
      </Field>
      <Field
        label="Description (optional)"
        htmlFor="description"
        error={errors.description?.message}
      >
        <Input
          id="description"
          placeholder="Homeroom for grade 9"
          {...form.register("description")}
        />
      </Field>
      <Field
        label="Class teacher (optional)"
        htmlFor="classTeacherId"
        error={errors.classTeacherId?.message}
        hint="The homeroom teacher. They can take attendance for every section of this class."
      >
        {/* "No class teacher" is "" -> undefined to the schema, so it stays optional. */}
        <Select
          id="classTeacherId"
          {...form.register("classTeacherId", { setValueAs: blankToUndefined })}
        >
          <option value="">No class teacher</option>
          {teachers.data.map((t) => (
            <option key={t._id} value={t._id}>
              {fullName(t)} ({t.employeeId})
            </option>
          ))}
        </Select>
      </Field>
      <Field
        label="Subjects taught"
        htmlFor="subjectIds"
        error={errors.subjectIds?.message}
      >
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
            : "Create class"}
      </Button>
    </form>
  );
}
