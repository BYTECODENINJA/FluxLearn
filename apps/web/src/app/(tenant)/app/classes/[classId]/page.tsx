"use client";

import { use, useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRightLeft,
  Pencil,
  Plus,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
} from "lucide-react";
import { api } from "@/lib/api_client";
import { FormDrawer } from "@/components/layout/form_drawer";
import { PageHeader } from "@/components/layout/page_header";
import { ConfirmDialog } from "@/components/layout/confirm_dialog";
import { DataCard, EmptyState } from "@/components/data/data_card";
import { SimpleTable, type Column } from "@/components/data/simple_table";
import { RowActions } from "@/components/data/row_actions";
import { ClassForm } from "@/components/school/class_form";
import { SectionForm } from "@/components/school/section_form";
import { EnrollStudents } from "@/components/school/enroll_students";
import { Can, useCan } from "@/components/permissions/can";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { errorMessage, fullName } from "@/lib/form";
import { useListParams } from "@/lib/use_list_params";
import { useDeleteRecord, useRecordDrawer } from "@/lib/use_records";
import {
  useSections,
  type ClassRow,
  type SectionRow,
  type StudentRow,
} from "@/lib/school_data";
import { useSampleMode } from "@/providers/sample_mode";
import { cn } from "@/lib/utils";

const ROSTER_REFRESH = [
  "students",
  "sections",
  "classes",
  "attendance-summary",
  "dashboard-summary",
];
const SECTION_PARAM = ["section"] as const;

export default function ClassDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const qc = useQueryClient();
  const can = useCan();
  const sample = useSampleMode();
  const url = useListParams(SECTION_PARAM);

  const classQ = useQuery({
    queryKey: ["class", id, sample.on ? "demo" : "live"],
    queryFn: () => api.get<ClassRow>(`/classes/${id}`),
  });
  const cls = classQ.data ?? null;

  const sections = useSections(id);
  const selected =
    sections.data.find((s) => s._id === url.values.section) ??
    sections.data[0] ??
    null;

  const classDrawer = useRecordDrawer<ClassRow>();
  const sectionDrawer = useRecordDrawer<SectionRow>();
  const [enrolling, setEnrolling] = useState(false);
  const [moving, setMoving] = useState<StudentRow | null>(null);
  const deleteSection = useDeleteRecord<SectionRow>({
    path: "/sections",
    invalidate: [
      "sections",
      "classes",
      "attendance-summary",
      "dashboard-summary",
    ],
    noun: "Section",
    onDeleted: () => url.set({ section: "" }),
  });

  const roster = useQuery({
    queryKey: [
      "students",
      "roster",
      selected?._id,
      sample.on ? "demo" : "live",
    ],
    queryFn: () =>
      api.get<StudentRow[]>("/students", {
        query: { sectionId: selected!._id, pageSize: 100 },
      }),
    enabled: Boolean(selected),
  });
  const rosterRows = useMemo(
    () =>
      [...(roster.data ?? [])].sort(
        (a, b) =>
          (a.enrollment?.rollNumber || "\uffff").localeCompare(
            b.enrollment?.rollNumber || "\uffff",
            undefined,
            { numeric: true }
          ) || a.lastName.localeCompare(b.lastName)
      ),
    [roster.data]
  );

  const [withdrawing, setWithdrawing] = useState<StudentRow | null>(null);
  const withdraw = useMutation({
    mutationFn: (s: StudentRow) =>
      api.patch(`/enrollments/${s.enrollment!._id}`, { status: "withdrawn" }),
    onSuccess: (_d, s) => {
      toast.success(
        `${fullName(s)} was removed from ${selected?.name ?? "the section"}.`
      );
      for (const key of ROSTER_REFRESH)
        void qc.invalidateQueries({ queryKey: [key] });
      setWithdrawing(null);
    },
    onError: (err: unknown) =>
      toast.error(errorMessage(err, "Could not withdraw the student.")),
  });

  const totalStudents = sections.data.reduce(
    (sum, s) => sum + (s.enrolledCount ?? 0),
    0
  );
  const totalCapacity = sections.data.reduce(
    (sum, s) => sum + (s.capacity || 0),
    0
  );
  const seatsLeft =
    selected && selected.capacity > 0
      ? Math.max(0, selected.capacity - (selected.enrolledCount ?? 0))
      : null;

  const sectionColumns: Column<SectionRow>[] = [
    {
      key: "name",
      header: "Section",
      render: (r) => (
        <button
          type="button"
          onClick={() => url.set({ section: r._id })}
          className={cn(
            "font-medium underline-offset-4 hover:underline",
            selected?._id === r._id && "text-primary"
          )}
          aria-pressed={selected?._id === r._id}
        >
          Section {r.name}
        </button>
      ),
    },
    {
      key: "teacher",
      header: "Section teacher",
      render: (r) =>
        r.teacher ? (
          r.teacher.name
        ) : (
          <span className="text-muted-foreground">Unassigned</span>
        ),
    },
    {
      key: "seats",
      header: "Students",
      render: (r) => (
        <Seats enrolled={r.enrolledCount ?? 0} capacity={r.capacity} />
      ),
    },
    {
      key: "actions",
      header: "",
      render: (r) => (
        <RowActions
          label={`Section ${r.name}`}
          actions={[
            {
              label: "View students",
              icon: Users,
              onSelect: () => url.set({ section: r._id }),
            },
            {
              label: "Edit",
              icon: Pencil,
              onSelect: () => sectionDrawer.openEdit(r),
              hidden: !can("section:update"),
            },
            {
              label: "Delete",
              icon: Trash2,
              destructive: true,
              onSelect: () => deleteSection.ask(r),
              hidden: !can("section:delete"),
            },
          ]}
        />
      ),
    },
  ];

  const rosterColumns: Column<StudentRow>[] = [
    {
      key: "name",
      header: "Student",
      render: (r) => (
        <div>
          <p className="font-medium">{fullName(r)}</p>
          <p className="text-muted-foreground font-mono text-xs">
            {r.admissionNumber}
          </p>
        </div>
      ),
    },
    {
      key: "roll",
      header: "Roll no.",
      className: "tabular-nums",
      render: (r) =>
        r.enrollment?.rollNumber ?? (
          <span className="text-muted-foreground">—</span>
        ),
    },
    {
      key: "gender",
      header: "Gender",
      hideOnMobile: true,
      render: (r) => <span className="capitalize">{r.gender}</span>,
    },
    {
      key: "actions",
      header: "",
      render: (r) =>
        r.enrollment ? (
          <RowActions
            label={fullName(r)}
            actions={[
              {
                label: "Move or set roll no.",
                icon: ArrowRightLeft,
                onSelect: () => setMoving(r),
                hidden: !can("student:update"),
              },
              {
                label: "Withdraw from section",
                icon: UserMinus,
                destructive: true,
                onSelect: () => setWithdrawing(r),
                hidden: !can("student:update"),
              },
            ]}
          />
        ) : null,
    },
  ];

  if (classQ.isError) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Class not found"
          description="It may have been deleted."
        >
          <Button asChild variant="outline" size="sm">
            <Link href="/app/classes">
              <ArrowLeft aria-hidden /> Back to classes
            </Link>
          </Button>
        </PageHeader>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={cls ? cls.name : "Class"}
        description={
          cls
            ? [
                cls.academicYear?.name,
                cls.classTeacher
                  ? `Class teacher: ${cls.classTeacher.name}`
                  : "No class teacher",
              ]
                .filter(Boolean)
                .join(" · ")
            : "Loading..."
        }
      >
        <Button asChild variant="outline" size="sm">
          <Link href="/app/classes">
            <ArrowLeft aria-hidden /> Classes
          </Link>
        </Button>
        <Can permission="class:update">
          <Button
            variant="outline"
            size="sm"
            onClick={() => cls && classDrawer.openEdit(cls)}
            disabled={!cls}
          >
            <Pencil aria-hidden /> Edit class
          </Button>
        </Can>
        <Can permission="section:create">
          <Button size="sm" onClick={sectionDrawer.openCreate}>
            <Plus aria-hidden /> Add section
          </Button>
        </Can>
      </PageHeader>

      <section className="grid grid-cols-1 gap-3 min-[24rem]:grid-cols-3">
        <Stat label="Sections" value={sections.data.length} />
        <Stat label="Students" value={totalStudents} />
        <Stat label="Seats" value={totalCapacity > 0 ? totalCapacity : "—"} />
      </section>

      <DataCard
        title="Sections"
        description="Pick a section to see and manage its students."
      >
        <SimpleTable
          rows={sections.data}
          columns={sectionColumns}
          isLoading={sections.isLoading}
          empty={
            <EmptyState
              title="No sections yet"
              description='Add at least one section (for example "A") before enrolling students.'
            />
          }
        />
      </DataCard>

      {selected ? (
        <DataCard
          title={`Section ${selected.name} — students`}
          description={
            selected.teacher
              ? `Section teacher: ${selected.teacher.name}`
              : "No section teacher assigned."
          }
        >
          <div className="border-border flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3">
            <Seats
              enrolled={selected.enrolledCount ?? 0}
              capacity={selected.capacity}
              wide
            />
            <Can permission="student:create">
              <Button
                size="sm"
                onClick={() => setEnrolling(true)}
                disabled={seatsLeft === 0 || !cls}
              >
                <UserPlus aria-hidden /> Enroll students
              </Button>
            </Can>
          </div>
          <SimpleTable
            rows={rosterRows}
            columns={rosterColumns}
            isLoading={roster.isLoading}
            isError={roster.isError}
            onRetry={() => void roster.refetch()}
            empty={
              <EmptyState
                title="No students in this section"
                description="Enroll students who don't have a class yet this year."
              />
            }
          />
        </DataCard>
      ) : null}

      <FormDrawer
        open={classDrawer.open}
        title={cls ? `Edit ${cls.name}` : "Edit class"}
        onClose={classDrawer.close}
      >
        <ClassForm
          key={classDrawer.editing?._id ?? "none"}
          initial={classDrawer.editing}
          onDone={classDrawer.close}
        />
      </FormDrawer>

      <FormDrawer
        open={sectionDrawer.open}
        title={
          sectionDrawer.editing
            ? `Edit section ${sectionDrawer.editing.name}`
            : "New section"
        }
        description={
          cls ? `A group of students inside ${cls.name}.` : undefined
        }
        onClose={sectionDrawer.close}
      >
        <SectionForm
          key={sectionDrawer.editing?._id ?? "new"}
          classId={id}
          initial={sectionDrawer.editing}
          onDone={sectionDrawer.close}
        />
      </FormDrawer>

      <FormDrawer
        open={enrolling && Boolean(selected && cls)}
        title={
          selected
            ? `Enroll into ${cls?.name ?? ""} · ${selected.name}`
            : "Enroll students"
        }
        description={
          seatsLeft === null
            ? "No capacity limit."
            : `${seatsLeft} seat${seatsLeft === 1 ? "" : "s"} left.`
        }
        onClose={() => setEnrolling(false)}
      >
        {selected && cls ? (
          <EnrollStudents
            sectionId={selected._id}
            sectionLabel={`${cls.name} · ${selected.name}`}
            academicYearId={cls.academicYearId}
            seatsLeft={seatsLeft}
            onDone={() => setEnrolling(false)}
          />
        ) : null}
      </FormDrawer>

      <FormDrawer
        open={Boolean(moving)}
        title={moving ? `Move ${fullName(moving)}` : "Move student"}
        description="Change the section or roll number for this academic year."
        onClose={() => setMoving(null)}
      >
        {moving && cls ? (
          <MoveStudentForm
            key={moving._id}
            student={moving}
            academicYearId={cls.academicYearId}
            onDone={() => setMoving(null)}
          />
        ) : null}
      </FormDrawer>

      <ConfirmDialog
        open={Boolean(deleteSection.target)}
        title={`Delete section ${deleteSection.target?.name ?? ""}?`}
        description="Only empty sections can be deleted. Move or withdraw its students first."
        pending={deleteSection.pending}
        onConfirm={deleteSection.confirm}
        onClose={deleteSection.cancel}
      />

      <ConfirmDialog
        open={Boolean(withdrawing)}
        title={
          withdrawing
            ? `Withdraw ${fullName(withdrawing)}?`
            : "Withdraw student?"
        }
        description="They leave this section's roster and attendance register. Their student record and past attendance stay."
        confirmLabel="Withdraw"
        pendingLabel="Withdrawing…"
        pending={withdraw.isPending}
        onConfirm={() => withdrawing && withdraw.mutate(withdrawing)}
        onClose={() => (withdraw.isPending ? undefined : setWithdrawing(null))}
      />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="bg-card rounded-2xl border p-3 shadow-sm sm:p-4">
      <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
        {label}
      </p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function Seats({
  enrolled,
  capacity,
  wide,
}: {
  enrolled: number;
  capacity: number;
  wide?: boolean;
}) {
  if (!capacity) {
    return <span className="tabular-nums">{enrolled} enrolled</span>;
  }
  const pct = Math.min(100, Math.round((enrolled / capacity) * 100));
  const full = enrolled >= capacity;
  return (
    <div
      className={cn(
        "flex min-w-0 items-center gap-2",
        wide ? "sm:min-w-48" : "sm:min-w-28"
      )}
    >
      <div
        className="bg-muted h-1.5 flex-1 overflow-hidden rounded-full"
        role="meter"
        aria-valuenow={enrolled}
        aria-valuemin={0}
        aria-valuemax={capacity}
        aria-label="Seats filled"
      >
        <div
          className={cn(
            "h-full rounded-full",
            full ? "bg-destructive" : "bg-primary"
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="text-sm tabular-nums">
        {enrolled}/{capacity}
      </span>
    </div>
  );
}

function MoveStudentForm({
  student,
  academicYearId,
  onDone,
}: {
  student: StudentRow;
  academicYearId: string;
  onDone: () => void;
}) {
  const qc = useQueryClient();
  const allSections = useSections();
  const options = allSections.data.filter(
    (s) => s.academicYearId === academicYearId
  );
  const enrollment = student.enrollment!;
  const [sectionId, setSectionId] = useState(enrollment.sectionId);
  const [rollNumber, setRollNumber] = useState(enrollment.rollNumber ?? "");

  const mutation = useMutation({
    mutationFn: () => {
      const body: { sectionId?: string; rollNumber?: string } = {};
      if (sectionId !== enrollment.sectionId) body.sectionId = sectionId;
      if (rollNumber.trim() !== (enrollment.rollNumber ?? ""))
        body.rollNumber = rollNumber.trim();
      return api.patch(`/enrollments/${enrollment._id}`, body);
    },
    onSuccess: () => {
      toast.success("Enrollment updated.");
      for (const key of ROSTER_REFRESH)
        void qc.invalidateQueries({ queryKey: [key] });
      onDone();
    },
    onError: (err: unknown) =>
      toast.error(errorMessage(err, "Could not update the enrollment.")),
  });

  const unchanged =
    sectionId === enrollment.sectionId &&
    rollNumber.trim() === (enrollment.rollNumber ?? "");

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        mutation.mutate();
      }}
      aria-busy={mutation.isPending}
    >
      <Field label="Section" htmlFor="move-section">
        <Select
          id="move-section"
          value={sectionId}
          onChange={(e) => setSectionId(e.target.value)}
        >
          {options.map((s) => {
            const full = s.capacity > 0 && (s.enrolledCount ?? 0) >= s.capacity;
            return (
              <option
                key={s._id}
                value={s._id}
                disabled={full && s._id !== enrollment.sectionId}
              >
                {s.className ? `${s.className} · ` : ""}
                {s.name}
                {s.capacity > 0
                  ? ` (${s.enrolledCount ?? 0}/${s.capacity})`
                  : ""}
                {full && s._id !== enrollment.sectionId ? " - full" : ""}
              </option>
            );
          })}
        </Select>
      </Field>
      <Field
        label="Roll number"
        htmlFor="move-roll"
        hint="Optional. Orders the attendance register."
      >
        <Input
          id="move-roll"
          inputMode="numeric"
          maxLength={20}
          value={rollNumber}
          onChange={(e) => setRollNumber(e.target.value)}
        />
      </Field>
      <Button type="submit" disabled={unchanged || mutation.isPending}>
        {mutation.isPending ? "Saving…" : "Save"}
      </Button>
    </form>
  );
}
