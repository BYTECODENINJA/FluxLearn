"use client";

import { useEffect, useMemo } from "react";
import { useForm } from "react-hook-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { z } from "zod";
import {
  createStudentSchema,
  updateStudentSchema,
} from "@fluxlearn/validation/people";
import { objectId } from "@fluxlearn/validation/common";
import { api } from "@/lib/api_client";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import {
  applyServerErrors,
  blankToUndefined,
  errorMessage,
  toDateInput,
  schemaResolver,
} from "@/lib/form";
import {
  useAcademicYears,
  useClasses,
  useSections,
  type CurrentEnrollment,
  type StudentRow,
} from "@/lib/school_data";

const REFRESH = [
  "students",
  "sections",
  "classes",
  "attendance-summary",
  "dashboard-summary",
];

// The shared admission schema (minus parent links, which are managed from the
// Parents page) plus the class placement fields this form also handles.
const studentFormSchema = createStudentSchema.omit({ parentIds: true }).extend({
  classId: objectId.optional(),
  sectionId: objectId.optional(),
  rollNumber: z.string().trim().max(20).optional(),
});

interface StudentFormValues {
  admissionNumber: string;
  firstName: string;
  lastName: string;
  gender: "male" | "female" | "other" | "unspecified";
  phone: string;
  dateOfBirth: string;
  address: string;
  classId: string;
  sectionId: string;
  rollNumber: string;
}

interface StudentDetail extends StudentRow {
  dateOfBirth?: string | null;
  address?: string | null;
}

interface EnrollmentRow {
  _id: string;
  academicYearId: string;
  sectionId: string;
  status: "active" | "transferred" | "graduated" | "withdrawn";
  rollNumber: string | null;
}

// Edit loads the full record first: list rows omit DOB and address.
export function StudentEditor({
  row,
  onDone,
}: {
  row: StudentRow | null;
  onDone: () => void;
}) {
  const detail = useQuery({
    queryKey: ["student", row?._id],
    queryFn: () => api.get<StudentDetail>(`/students/${row!._id}`),
    enabled: Boolean(row),
  });
  if (!row)
    return <StudentForm initial={null} enrollment={null} onDone={onDone} />;
  if (detail.isLoading)
    return <p className="text-muted-foreground text-sm">Loading...</p>;
  if (detail.isError || !detail.data) {
    return (
      <div className="space-y-3 text-sm" role="alert">
        <p>This student could not be loaded.</p>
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
    <StudentForm
      initial={detail.data}
      enrollment={row.enrollment ?? null}
      onDone={onDone}
    />
  );
}

function StudentForm({
  initial,
  enrollment,
  onDone,
}: {
  initial: StudentDetail | null;
  enrollment: CurrentEnrollment | null;
  onDone: () => void;
}) {
  const qc = useQueryClient();
  const years = useAcademicYears();
  const classes = useClasses();
  const form = useForm<StudentFormValues>({
    resolver: schemaResolver(studentFormSchema),
    defaultValues: {
      admissionNumber: initial?.admissionNumber ?? "",
      firstName: initial?.firstName ?? "",
      lastName: initial?.lastName ?? "",
      gender: initial?.gender ?? "unspecified",
      phone: initial?.phone ?? "",
      dateOfBirth: toDateInput(initial?.dateOfBirth),
      address: initial?.address ?? "",
      classId: enrollment?.classId ?? "",
      sectionId: enrollment?.sectionId ?? "",
      rollNumber: enrollment?.rollNumber ?? "",
    },
    mode: "onTouched",
  });

  const classId = form.watch("classId");
  const sections = useSections(classId || undefined, Boolean(classId));
  const multiYear = years.data.length > 1;
  const classOptions = useMemo(() => {
    // Current-year classes first, then the rest by name.
    return [...classes.data].sort(
      (a, b) =>
        Number(Boolean(b.academicYear?.isCurrent)) -
          Number(Boolean(a.academicYear?.isCurrent)) ||
        a.name.localeCompare(b.name, undefined, { numeric: true })
    );
  }, [classes.data]);

  // Changing the class clears a section that belongs to another class.
  useEffect(() => {
    const current = form.getValues("sectionId");
    if (
      current &&
      !sections.isLoading &&
      !sections.data.some((s) => s._id === current)
    ) {
      form.setValue("sectionId", "");
    }
  }, [classId, sections.data, sections.isLoading, form]);

  const mutation = useMutation({
    mutationFn: async (values: StudentFormValues) => {
      const parsed = studentFormSchema.parse(values);
      const { classId: _c, sectionId, rollNumber, ...student } = parsed;
      const saved = initial
        ? await api.patch<{ _id: string }>(
            `/students/${initial._id}`,
            updateStudentSchema.parse(student)
          )
        : await api.post<{ _id: string }>(
            "/students",
            createStudentSchema.parse(student)
          );
      const studentId = initial?._id ?? saved._id;

      if (!sectionId) return { placed: false };
      const section = sections.data.find((s) => s._id === sectionId);
      const cls = classes.data.find((c) => c._id === values.classId);
      const academicYearId = section?.academicYearId ?? cls?.academicYearId;
      if (!academicYearId) return { placed: false };
      try {
        const changed = await saveEnrollment(studentId, enrollment, {
          academicYearId,
          sectionId,
          rollNumber: rollNumber ?? "",
        });
        return { placed: changed };
      } catch (err) {
        // The student record is saved; only the class placement failed.
        throw new PlacementError(
          errorMessage(err, "Could not place the student in that section.")
        );
      }
    },
    onSuccess: ({ placed }) => {
      toast.success(
        initial
          ? placed
            ? "Student updated and class changed."
            : "Student updated."
          : placed
            ? "Student added and enrolled."
            : "Student added."
      );
      for (const key of REFRESH) void qc.invalidateQueries({ queryKey: [key] });
      if (initial)
        void qc.invalidateQueries({ queryKey: ["student", initial._id] });
      onDone();
    },
    onError: (err: unknown) => {
      if (err instanceof PlacementError) {
        for (const key of REFRESH)
          void qc.invalidateQueries({ queryKey: [key] });
        toast.error(
          `${initial ? "Saved" : "Student added"}, but ${err.message}`
        );
        onDone();
        return;
      }
      const mapped = applyServerErrors(err, form.setError, [
        "admissionNumber",
        "firstName",
        "lastName",
        "phone",
        "dateOfBirth",
        "address",
      ]);
      if (!mapped)
        toast.error(errorMessage(err, "Could not save the student."));
    },
  });

  const { errors } = form.formState;
  const blank = { setValueAs: blankToUndefined };
  return (
    <form
      onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
      className="space-y-5"
      noValidate
      aria-busy={mutation.isPending}
    >
      <fieldset className="space-y-4">
        <legend className="text-sm font-semibold">Student</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Admission number"
            htmlFor="admissionNumber"
            error={errors.admissionNumber?.message}
          >
            <Input
              id="admissionNumber"
              placeholder="STU-2026-014"
              {...form.register("admissionNumber")}
            />
          </Field>
          <Field label="Gender" htmlFor="gender" error={errors.gender?.message}>
            <Select id="gender" {...form.register("gender")}>
              <option value="unspecified">Prefer not to say</option>
              <option value="female">Female</option>
              <option value="male">Male</option>
              <option value="other">Other</option>
            </Select>
          </Field>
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
          <Field
            label="Phone (optional)"
            htmlFor="phone"
            error={errors.phone?.message}
          >
            <Input
              id="phone"
              type="tel"
              inputMode="tel"
              placeholder="+1 555 0100"
              {...form.register("phone", blank)}
            />
          </Field>
        </div>
        <Field
          label="Address (optional)"
          htmlFor="address"
          error={errors.address?.message}
        >
          <Input
            id="address"
            placeholder="12 Lake Road, Springfield"
            {...form.register("address", blank)}
          />
        </Field>
        <p className="text-muted-foreground text-xs">
          Phone, date of birth, and address are stored encrypted.
        </p>
      </fieldset>
      <fieldset className="space-y-4 border-t pt-5">
        <legend className="text-sm font-semibold">Class placement</legend>
        {classes.data.length === 0 && !classes.isLoading ? (
          <p className="text-muted-foreground text-sm">
            No classes yet. You can place this student once classes and sections
            exist.
          </p>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Class" htmlFor="classId">
                <Select id="classId" {...form.register("classId", blank)}>
                  <option value="">
                    {enrollment ? "Keep current class" : "Not yet"}
                  </option>
                  {classOptions.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.name}
                      {multiYear && c.academicYear
                        ? ` · ${c.academicYear.name}`
                        : ""}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field
                label="Section"
                htmlFor="sectionId"
                error={errors.sectionId?.message}
              >
                <Select
                  id="sectionId"
                  disabled={!classId}
                  {...form.register("sectionId", blank)}
                >
                  <option value="">
                    {classId ? "Pick a section" : "Pick a class first"}
                  </option>
                  {sections.data.map((s) => {
                    const full =
                      s.capacity > 0 &&
                      (s.enrolledCount ?? 0) >= s.capacity &&
                      s._id !== enrollment?.sectionId;
                    return (
                      <option key={s._id} value={s._id} disabled={full}>
                        {s.name}
                        {s.capacity > 0
                          ? ` (${s.enrolledCount ?? 0}/${s.capacity})`
                          : ""}
                        {full ? " — full" : ""}
                      </option>
                    );
                  })}
                </Select>
              </Field>
            </div>
            <Field
              label="Roll number (optional)"
              htmlFor="rollNumber"
              error={errors.rollNumber?.message}
            >
              <Input
                id="rollNumber"
                inputMode="numeric"
                className="sm:max-w-48"
                {...form.register("rollNumber", blank)}
              />
            </Field>
          </>
        )}
      </fieldset>

      <Button type="submit" disabled={mutation.isPending}>
        {mutation.isPending
          ? "Saving..."
          : initial
            ? "Save changes"
            : "Add student"}
      </Button>
    </form>
  );
}

class PlacementError extends Error {}

// Place a student in a section for one academic year: move the existing
// enrollment for that year (re-activating it if it was closed) or create one.
// Returns false when nothing needed to change.
async function saveEnrollment(
  studentId: string,
  current: CurrentEnrollment | null,
  target: { academicYearId: string; sectionId: string; rollNumber: string }
): Promise<boolean> {
  if (
    current &&
    current.sectionId === target.sectionId &&
    (current.rollNumber ?? "") === target.rollNumber
  ) {
    return false;
  }
  const existing = await api.get<EnrollmentRow[]>("/enrollments", {
    query: { studentId, academicYearId: target.academicYearId, pageSize: 1 },
  });
  const sameYear = existing[0];
  if (sameYear) {
    const body: { sectionId?: string; rollNumber?: string; status?: "active" } =
      {};
    if (sameYear.sectionId !== target.sectionId)
      body.sectionId = target.sectionId;
    if ((sameYear.rollNumber ?? "") !== target.rollNumber)
      body.rollNumber = target.rollNumber;
    if (sameYear.status !== "active") body.status = "active";
    if (Object.keys(body).length === 0) return false;
    await api.patch(`/enrollments/${sameYear._id}`, body);
    return true;
  }
  await api.post("/enrollments", {
    studentId,
    academicYearId: target.academicYearId,
    sectionId: target.sectionId,
    ...(target.rollNumber ? { rollNumber: target.rollNumber } : {}),
  });
  return true;
}
