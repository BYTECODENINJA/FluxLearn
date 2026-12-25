"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { GraduationCap, Pencil, Plus, Trash2 } from "lucide-react";
import {
  ADMISSION_STATUSES,
  admissionStatusSchema,
  createAdmissionSchema,
  enrollAdmissionSchema,
  updateAdmissionSchema,
} from "@fluxlearn/validation/operations";
import { api } from "@/lib/api_client";
import {
  applyServerErrors,
  blankToUndefined,
  errorMessage,
  schemaResolver,
  toDateInput,
} from "@/lib/form";
import { formatDate } from "@/lib/format";
import {
  currentYear,
  useAcademicYears,
  useClasses,
  useSections,
} from "@/lib/school_data";
import { useListParams } from "@/lib/use_list_params";
import { useCan } from "@/components/permissions/can";
import { PageHeader } from "@/components/layout/page_header";
import { FormDrawer } from "@/components/layout/form_drawer";
import { ConfirmDialog } from "@/components/layout/confirm_dialog";
import { DataCard, EmptyState } from "@/components/data/data_card";
import { SimpleTable, type Column } from "@/components/data/simple_table";
import { Pager } from "@/components/data/pager";
import { SearchInput } from "@/components/data/search_input";
import { RowActions } from "@/components/data/row_actions";
import { StatusPill } from "@/components/records/status_pil";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

type Status = (typeof ADMISSION_STATUSES)[number];

interface Application {
  _id: string;
  applicationNumber: string;
  academicYearId: string;
  desiredClassId: string;
  desiredClassName: string | null;
  firstName: string;
  lastName: string;
  gender: string;
  previousSchool: string;
  guardianFirstName: string;
  guardianLastName: string;
  guardianRelation: string;
  guardianEmail: string;
  notes: string;
  status: Status;
  interviewAt: string | null;
  decisionNote?: string;
  studentId: string | null;
  createdAt: string;
}

const LABEL: Record<Status, string> = {
  submitted: "Submitted",
  reviewing: "Reviewing",
  interview: "Interview",
  offered: "Offered",
  enrolled: "Enrolled",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
};
const TONE: Record<Status, string> = {
  submitted: "pending",
  reviewing: "pending",
  interview: "late",
  offered: "excused",
  enrolled: "present",
  rejected: "absent",
  withdrawn: "cancelled",
};
const MOVES: Exclude<Status, "enrolled">[] = [
  "submitted",
  "reviewing",
  "interview",
  "offered",
  "rejected",
  "withdrawn",
];
const KEYS = ["status", "q"] as const;

export default function AdmissionsPage() {
  const can = useCan();
  const qc = useQueryClient();
  const url = useListParams(KEYS);
  const [editing, setEditing] = useState<Application | "new" | null>(null);
  const [enrolling, setEnrolling] = useState<Application | null>(null);
  const [moving, setMoving] = useState<Application | null>(null);
  const [deleting, setDeleting] = useState<Application | null>(null);

  const summary = useQuery({
    queryKey: ["admissions", "summary"],
    queryFn: () =>
      api.get<Partial<Record<Status, number>>>("/admissions/summary"),
  });
  const list = useQuery({
    queryKey: ["admissions", url.values, url.page],
    queryFn: () =>
      api.getPage<Application[]>("/admissions", {
        status: url.values.status || undefined,
        q: url.values.q || undefined,
        page: url.page,
        pageSize: 25,
      }),
  });
  const remove = useMutation({
    mutationFn: (a: Application) => api.delete(`/admissions/${a._id}`),
    onSuccess: () => {
      toast.success("Application deleted.");
      setDeleting(null);
      void qc.invalidateQueries({ queryKey: ["admissions"] });
    },
    onError: (err) => {
      toast.error(errorMessage(err, "The application could not be deleted."));
      setDeleting(null);
    },
  });
  const manage = can("admission:manage");
  const total = Object.values(summary.data ?? {}).reduce(
    (a, b) => a + (b ?? 0),
    0
  );

  const columns: Column<Application>[] = [
    {
      key: "name",
      header: "Applicant",
      render: (a) => (
        <span>
          <span className="font-medium">
            {a.firstName} {a.lastName}
          </span>
          <span className="text-muted-foreground block font-mono text-xs">
            {a.applicationNumber}
          </span>
        </span>
      ),
    },
    {
      key: "class",
      header: "Class",
      render: (a) => a.desiredClassName ?? "—",
    },
    {
      key: "guardian",
      header: "Guardian",
      render: (a) => (
        <span>
          {a.guardianFirstName} {a.guardianLastName}
          <span className="text-muted-foreground block text-xs capitalize">
            {a.guardianRelation}
          </span>
        </span>
      ),
      hideOnMobile: true,
    },
    {
      key: "status",
      header: "Status",
      render: (a) => (
        <span>
          <StatusPill status={TONE[a.status]} label={LABEL[a.status]} />
          {a.status === "interview" && a.interviewAt ? (
            <span className="text-muted-foreground block text-xs">
              {formatDate(a.interviewAt)}
            </span>
          ) : null}
        </span>
      ),
    },
    {
      key: "applied",
      header: "Applied",
      render: (a) => formatDate(a.createdAt),
      hideOnMobile: true,
    },
    {
      key: "actions",
      header: "",
      render: (a) =>
        manage && a.status !== "enrolled" ? (
          <RowActions
            label={`${a.firstName} ${a.lastName}`}
            actions={[
              { label: "Move to...", onSelect: () => setMoving(a) },
              {
                label: "Enroll",
                icon: GraduationCap,
                onSelect: () => setEnrolling(a),
                hidden:
                  !can("student:create") ||
                  a.status === "rejected" ||
                  a.status === "withdrawn",
              },
              { label: "Edit", icon: Pencil, onSelect: () => setEditing(a) },
              {
                label: "Delete",
                icon: Trash2,
                destructive: true,
                onSelect: () => setDeleting(a),
              },
            ]}
          />
        ) : null,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Admissions"
        description="Applications from first contact to enrolment."
      >
        {manage ? (
          <Button size="sm" onClick={() => setEditing("new")}>
            <Plus aria-hidden /> New application
          </Button>
        ) : null}
      </PageHeader>
      <div
        className="flex flex-wrap gap-2"
        role="group"
        aria-label="Filter by status"
      >
        <Button
          size="sm"
          variant={!url.values.status ? "default" : "outline"}
          onClick={() => url.set({ status: "", q: url.values.q })}
        >
          All <span className="opacity-70">{total}</span>
        </Button>
        {ADMISSION_STATUSES.map((s) => (
          <Button
            key={s}
            size="sm"
            variant={url.values.status === s ? "default" : "outline"}
            onClick={() => url.set({ status: s, q: url.values.q })}
          >
            {LABEL[s]}{" "}
            <span className="opacity-70">{summary.data?.[s] ?? 0}</span>
          </Button>
        ))}
      </div>
      <DataCard>
        <div className="border-b p-4">
          <SearchInput
            value={url.values.q}
            onChange={(v) => url.set({ q: v, status: url.values.status })}
            placeholder="Search applicant, guardian or number"
          />
        </div>
        <SimpleTable
          rows={list.data?.items}
          columns={columns}
          isLoading={list.isLoading}
          isError={list.isError}
          onRetry={() => void list.refetch()}
          empty={
            <EmptyState
              title="No applications"
              description={manage ? "Add one with New application." : undefined}
            />
          }
        />
        {list.data ? (
          <Pager
            page={list.data.page}
            totalPages={list.data.totalPages}
            total={list.data.total}
            onPage={url.setPage}
          />
        ) : null}
      </DataCard>

      {editing ? (
        <ApplicationDrawer
          app={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      ) : null}
      {enrolling ? (
        <EnrollDrawer app={enrolling} onClose={() => setEnrolling(null)} />
      ) : null}
      {moving ? (
        <MoveDrawer app={moving} onClose={() => setMoving(null)} />
      ) : null}
      <ConfirmDialog
        open={deleting !== null}
        title={
          deleting
            ? `Delete ${deleting.firstName} ${deleting.lastName}'s application?`
            : ""
        }
        description="It's kept in the audit log."
        pending={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting)}
        onClose={() => !remove.isPending && setDeleting(null)}
      />
    </div>
  );
}

interface AppValues {
  academicYearId: string;
  desiredClassId: string;
  firstName: string;
  lastName: string;
  gender: "male" | "female" | "other" | "unspecified";
  dateOfBirth: string | undefined;
  address: string;
  previousSchool: string;
  guardianFirstName: string;
  guardianLastName: string;
  guardianRelation: "father" | "mother" | "guardian" | "other";
  guardianEmail: string;
  guardianPhone: string;
  notes: string;
}

type ApplicationDetail = Application & {
  dateOfBirth?: string | null;
  address?: string | null;
  guardianPhone?: string | null;
};

function ApplicationDrawer({
  app,
  onClose,
}: {
  app: Application | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const years = useAcademicYears();
  const detail = useQuery({
    queryKey: ["admission", app?._id],
    queryFn: () => api.get<ApplicationDetail>(`/admissions/${app!._id}`),
    enabled: Boolean(app),
  });
  const ready = !app || Boolean(detail.data);
  return (
    <FormDrawer
      open
      title={app ? "Edit application" : "New application"}
      description="Applicant and guardian details."
      onClose={onClose}
    >
      {app && detail.isError ? (
        <div className="space-y-3 text-sm" role="alert">
          <p>This application could not be loaded.</p>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void detail.refetch()}
          >
            Try again
          </Button>
        </div>
      ) : !ready ? (
        <p className="text-muted-foreground text-sm">Loading...</p>
      ) : (
        <ApplicationForm
          app={detail.data ?? null}
          defaultYear={currentYear(years.data)?._id ?? ""}
          onDone={() => {
            void qc.invalidateQueries({ queryKey: ["admissions"] });
            onClose();
          }}
        />
      )}
    </FormDrawer>
  );
}

function ApplicationForm({
  app,
  defaultYear,
  onDone,
}: {
  app: ApplicationDetail | null;
  defaultYear: string;
  onDone: () => void;
}) {
  const years = useAcademicYears();
  const form = useForm<AppValues>({
    resolver: schemaResolver(
      app ? updateAdmissionSchema : createAdmissionSchema
    ),
    defaultValues: {
      academicYearId: app?.academicYearId ?? defaultYear,
      desiredClassId: app?.desiredClassId ?? "",
      firstName: app?.firstName ?? "",
      lastName: app?.lastName ?? "",
      gender: (app?.gender as AppValues["gender"]) ?? "unspecified",
      dateOfBirth: toDateInput(app?.dateOfBirth ?? null),
      address: app?.address ?? "",
      previousSchool: app?.previousSchool ?? "",
      guardianFirstName: app?.guardianFirstName ?? "",
      guardianLastName: app?.guardianLastName ?? "",
      guardianRelation:
        (app?.guardianRelation as AppValues["guardianRelation"]) ?? "guardian",
      guardianEmail: app?.guardianEmail ?? "",
      guardianPhone: app?.guardianPhone ?? "",
      notes: app?.notes ?? "",
    },
  });
  const yearId = form.watch("academicYearId");
  useEffect(() => {
    // The current year arrives with the years query; default to it once known.
    if (!app && defaultYear && !yearId) {
      form.setValue("academicYearId", defaultYear);
    }
  }, [app, defaultYear, yearId, form]);
  const classes = useClasses(yearId || undefined);
  const save = useMutation({
    mutationFn: (v: AppValues) => {
      const body = {
        ...v,
        dateOfBirth: v.dateOfBirth ?? null,
      };
      return app
        ? api.patch(`/admissions/${app._id}`, body)
        : api.post("/admissions", body);
    },
    onSuccess: () => {
      toast.success(app ? "Application saved." : "Application added.");
      onDone();
    },
    onError: (err) => {
      if (
        !applyServerErrors(err, form.setError, [
          "academicYearId",
          "desiredClassId",
          "firstName",
          "lastName",
          "gender",
          "guardianFirstName",
          "guardianLastName",
          "guardianRelation",
          "guardianEmail",
          "guardianPhone",
          "dateOfBirth",
          "address",
        ])
      ) {
        toast.error(errorMessage(err, "The application could not be saved."));
      }
    },
  });
  const e = form.formState.errors;
  return (
    <form
      className="space-y-5"
      onSubmit={form.handleSubmit((v) => save.mutate(v))}
      noValidate
      aria-busy={save.isPending}
    >
      <fieldset className="space-y-4">
        <legend className="text-sm font-semibold">Placement</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Academic year"
            htmlFor="ad-year"
            error={e.academicYearId?.message}
          >
            <Select id="ad-year" {...form.register("academicYearId")}>
              <option value="">Pick a year</option>
              {years.data.map((y) => (
                <option key={y._id} value={y._id}>
                  {y.name}
                  {y.isCurrent ? " (current)" : ""}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Class applying for"
            htmlFor="ad-class"
            error={e.desiredClassId?.message}
          >
            <Select id="ad-class" {...form.register("desiredClassId")}>
              <option value="">Pick a class</option>
              {classes.data.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="text-sm font-semibold">Applicant</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="First name"
            htmlFor="ad-first"
            error={e.firstName?.message}
          >
            <Input
              id="ad-first"
              autoComplete="off"
              {...form.register("firstName")}
            />
          </Field>
          <Field
            label="Last name"
            htmlFor="ad-last"
            error={e.lastName?.message}
          >
            <Input
              id="ad-last"
              autoComplete="off"
              {...form.register("lastName")}
            />
          </Field>
          <Field label="Gender" htmlFor="ad-gender" error={e.gender?.message}>
            <Select id="ad-gender" {...form.register("gender")}>
              <option value="unspecified">Prefer not to say</option>
              <option value="female">Female</option>
              <option value="male">Male</option>
              <option value="other">Other</option>
            </Select>
          </Field>
          <Field
            label="Date of birth (optional)"
            htmlFor="ad-dob"
            error={e.dateOfBirth?.message}
          >
            <Input
              id="ad-dob"
              type="date"
              {...form.register("dateOfBirth", {
                setValueAs: blankToUndefined,
              })}
            />
          </Field>
        </div>
        <Field
          label="Address (optional)"
          htmlFor="ad-address"
          error={e.address?.message}
        >
          <Input id="ad-address" {...form.register("address")} />
        </Field>
        <Field
          label="Previous school (optional)"
          htmlFor="ad-prev"
          error={e.previousSchool?.message}
        >
          <Input id="ad-prev" {...form.register("previousSchool")} />
        </Field>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="text-sm font-semibold">Guardian</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="First name"
            htmlFor="ad-gf"
            error={e.guardianFirstName?.message}
          >
            <Input
              id="ad-gf"
              autoComplete="off"
              {...form.register("guardianFirstName")}
            />
          </Field>
          <Field
            label="Last name"
            htmlFor="ad-gl"
            error={e.guardianLastName?.message}
          >
            <Input
              id="ad-gl"
              autoComplete="off"
              {...form.register("guardianLastName")}
            />
          </Field>
          <Field
            label="Relation"
            htmlFor="ad-rel"
            error={e.guardianRelation?.message}
          >
            <Select id="ad-rel" {...form.register("guardianRelation")}>
              <option value="mother">Mother</option>
              <option value="father">Father</option>
              <option value="guardian">Guardian</option>
              <option value="other">Other</option>
            </Select>
          </Field>
          <Field
            label="Email (optional)"
            htmlFor="ad-ge"
            error={e.guardianEmail?.message}
          >
            <Input
              id="ad-ge"
              type="email"
              autoComplete="off"
              {...form.register("guardianEmail")}
            />
          </Field>
          <Field
            label="Phone (optional)"
            htmlFor="ad-gp"
            error={e.guardianPhone?.message}
          >
            <Input
              id="ad-gp"
              type="tel"
              inputMode="tel"
              {...form.register("guardianPhone")}
            />
          </Field>
        </div>
      </fieldset>

      <Field
        label="Notes (optional)"
        htmlFor="ad-notes"
        error={e.notes?.message}
      >
        <Textarea id="ad-notes" rows={3} {...form.register("notes")} />
      </Field>

      <Button type="submit" disabled={save.isPending}>
        {save.isPending
          ? "Saving..."
          : app
            ? "Save changes"
            : "Add application"}
      </Button>
    </form>
  );
}

interface EnrollValues {
  sectionId: string;
  admissionNumber: string;
  rollNumber?: string;
}

function EnrollDrawer({
  app,
  onClose,
}: {
  app: Application;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const sections = useSections(app.desiredClassId);
  const form = useForm<EnrollValues>({
    resolver: schemaResolver(enrollAdmissionSchema),
    defaultValues: {
      sectionId: "",
      admissionNumber: "",
      rollNumber: "",
    },
  });
  const save = useMutation({
    mutationFn: (v: EnrollValues) =>
      api.post(`/admissions/${app._id}/enroll`, {
        sectionId: v.sectionId,
        admissionNumber: v.admissionNumber,
        rollNumber: v.rollNumber?.trim() || undefined,
      }),
    onSuccess: () => {
      toast.success(`${app.firstName} ${app.lastName} enrolled.`);
      for (const key of [
        "admissions",
        "students",
        "classes",
        "sections",
        "dashboard-summary",
      ]) {
        void qc.invalidateQueries({ queryKey: [key] });
      }
      onClose();
    },
    onError: (err) => {
      if (
        !applyServerErrors(err, form.setError, [
          "sectionId",
          "admissionNumber",
          "rollNumber",
        ])
      ) {
        toast.error(errorMessage(err, "The student could not be enrolled."));
      }
    },
  });
  const e = form.formState.errors;
  return (
    <FormDrawer
      open
      title="Enroll applicant"
      description={`${app.firstName} ${app.lastName} · ${
        app.desiredClassName ?? "Selected class"
      }`}
      onClose={onClose}
    >
      <form
        className="space-y-4"
        onSubmit={form.handleSubmit((v) => save.mutate(v))}
        noValidate
        aria-busy={save.isPending}
      >
        <Field
          label="Section"
          htmlFor="en-section"
          error={e.sectionId?.message}
          hint={
            !sections.isLoading && sections.data.length === 0
              ? "Add a section to that class first."
              : undefined
          }
        >
          <Select id="en-section" {...form.register("sectionId")}>
            <option value="">Pick a section</option>
            {sections.data.map((s) => (
              <option key={s._id} value={s._id}>
                {s.name}
                {s.capacity
                  ? ` · ${Math.max(0, s.capacity - (s.enrolledCount ?? 0))} seats`
                  : ""}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="Admission number"
          htmlFor="en-number"
          error={e.admissionNumber?.message}
        >
          <Input
            id="en-number"
            placeholder="STU-2026-014"
            autoComplete="off"
            {...form.register("admissionNumber")}
          />
        </Field>
        <Field
          label="Roll number (optional)"
          htmlFor="en-roll"
          error={e.rollNumber?.message}
        >
          <Input id="en-roll" {...form.register("rollNumber")} />
        </Field>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? "Enrolling..." : "Enroll student"}
        </Button>
      </form>
    </FormDrawer>
  );
}

interface MoveValues {
  status: Exclude<Status, "enrolled">;
  interviewAt?: string;
  note: string;
}

function MoveDrawer({
  app,
  onClose,
}: {
  app: Application;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const initialStatus = (
    app.status === "enrolled" ? "submitted" : app.status
  ) as MoveValues["status"];
  const form = useForm<MoveValues>({
    resolver: schemaResolver(admissionStatusSchema),
    defaultValues: {
      status: initialStatus,
      interviewAt: toDateInput(app.interviewAt),
      note: app.decisionNote ?? "",
    },
  });
  const status = form.watch("status");
  const save = useMutation({
    mutationFn: (v: MoveValues) => {
      const body: Record<string, unknown> = {
        status: v.status,
        note: v.note.trim(),
      };
      if (v.status === "interview") {
        body.interviewAt = v.interviewAt || null;
      }
      return api.post(`/admissions/${app._id}/status`, body);
    },
    onSuccess: () => {
      toast.success("Application moved.");
      void qc.invalidateQueries({ queryKey: ["admissions"] });
      onClose();
    },
    onError: (err) => {
      if (
        !applyServerErrors(err, form.setError, [
          "status",
          "interviewAt",
          "note",
        ])
      ) {
        toast.error(errorMessage(err, "The application could not be moved."));
      }
    },
  });
  const e = form.formState.errors;
  return (
    <FormDrawer
      open
      title="Move application"
      description={`${app.firstName} ${app.lastName} · ${app.applicationNumber}`}
      onClose={onClose}
    >
      <form
        className="space-y-4"
        onSubmit={form.handleSubmit((v) => save.mutate(v))}
        noValidate
        aria-busy={save.isPending}
      >
        <Field label="Status" htmlFor="mv-status" error={e.status?.message}>
          <Select id="mv-status" {...form.register("status")}>
            {MOVES.map((s) => (
              <option key={s} value={s}>
                {LABEL[s]}
              </option>
            ))}
          </Select>
        </Field>
        {status === "interview" ? (
          <Field
            label="Interview date (optional)"
            htmlFor="mv-interview"
            error={e.interviewAt?.message}
          >
            <Input
              id="mv-interview"
              type="date"
              {...form.register("interviewAt", {
                setValueAs: blankToUndefined,
              })}
            />
          </Field>
        ) : null}
        <Field
          label="Note (optional)"
          htmlFor="mv-note"
          error={e.note?.message}
          hint="The decision note is shown to the admissions team."
        >
          <Textarea id="mv-note" rows={3} {...form.register("note")} />
        </Field>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? "Moving..." : "Move application"}
        </Button>
      </form>
    </FormDrawer>
  );
}
