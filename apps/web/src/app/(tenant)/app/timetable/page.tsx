"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { upsertTimetableSlotSchema } from "@fluxlearn/validation/operations";
import { api } from "@/lib/api_client";
import {
  applyServerErrors,
  blankToUndefined,
  errorMessage,
  schemaResolver,
} from "@/lib/form";
import { useLinkedStudents, useMyLinks } from "@/lib/me_data";
import { useSubjects, useTeachers } from "@/lib/school_data";
import { useListParams } from "@/lib/use_list_params";
import { useCan } from "@/components/permissions/can";
import { PageHeader } from "@/components/layout/page_header";
import { FormDrawer } from "@/components/layout/form_drawer";
import { DataCard, EmptyState } from "@/components/data/data_card";
import { SectionSelect } from "@/components/school/section_select";
import {
  DAY_NAMES,
  DEFAULT_TIMES,
  TimetableGrid,
  type Slot,
} from "@/components/operations/timetable_grid";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";

const KEYS = ["section", "child"] as const;

export default function TimetablePage() {
  const can = useCan();
  const { links } = useMyLinks();
  const staffView = can("section:read");
  const showMine = Boolean(links?.teacher);
  const showStudent = Boolean(links?.student || links?.parent);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Timetable"
        description={
          can("timetable:manage")
            ? "Weekly periods for each section. Click a period to set the subject, teacher and room."
            : "The week at a glance."
        }
      />
      {showMine && staffView ? (
        <Tabs defaultValue="mine" className="space-y-4">
          <TabsList>
            <TabsTrigger value="mine">My week</TabsTrigger>
            <TabsTrigger value="sections">Sections</TabsTrigger>
          </TabsList>
          <TabsContent value="mine">
            <MyWeek />
          </TabsContent>
          <TabsContent value="sections">
            <SectionWeek />
          </TabsContent>
        </Tabs>
      ) : staffView ? (
        <SectionWeek />
      ) : showStudent ? (
        <StudentWeek />
      ) : (
        <DataCard>
          <EmptyState
            title="No timetable to show"
            description="Your account isn't linked to a class yet."
          />
        </DataCard>
      )}
    </div>
  );
}

function MyWeek() {
  const q = useQuery({
    queryKey: ["timetable", "mine"],
    queryFn: () =>
      api.get<{ linked: boolean; slots: Slot[] }>("/timetable/mine"),
  });
  return (
    <DataCard
      title="My week"
      description="Every period you teach, across your sections."
    >
      <div className="p-3 sm:p-4">
        {q.isLoading ? (
          <div
            className="bg-muted h-64 animate-pulse rounded-lg"
            aria-busy="true"
          />
        ) : q.isError ? (
          <EmptyState
            title="Your timetable could not be loaded."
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
          <TimetableGrid slots={q.data?.slots ?? []} showSection />
        )}
      </div>
    </DataCard>
  );
}

function StudentWeek() {
  const url = useListParams(KEYS);
  const students = useLinkedStudents();
  const list = students.data ?? [];
  const selected = list.find((s) => s._id === url.values.child) ?? list[0];
  const q = useQuery({
    queryKey: ["timetable", "student", selected?._id],
    queryFn: () =>
      api.get<{
        placement: {
          className: string | null;
          sectionName: string | null;
        } | null;
        slots: Slot[];
      }>(`/timetable/student/${selected!._id}`),
    enabled: Boolean(selected),
  });
  return (
    <div className="space-y-4">
      {list.length > 1 ? (
        <div className="w-full space-y-1.5 sm:w-72">
          <Label htmlFor="tt-child">Child</Label>
          <Select
            id="tt-child"
            value={selected?._id ?? ""}
            onChange={(e) => url.set({ child: e.target.value })}
          >
            {list.map((s) => (
              <option key={s._id} value={s._id}>
                {s.name}
              </option>
            ))}
          </Select>
        </div>
      ) : null}
      <DataCard
        title={
          selected
            ? `${selected.relation === "self" ? "My" : `${selected.firstName}'s`} week`
            : "Week"
        }
        description={
          q.data?.placement
            ? `${q.data.placement.className ?? ""} · Section ${q.data.placement.sectionName ?? ""}`
            : undefined
        }
      >
        <div className="p-3 sm:p-4">
          {students.isLoading || q.isLoading ? (
            <div
              className="bg-muted h-64 animate-pulse rounded-lg"
              aria-busy="true"
            />
          ) : !selected ? (
            <EmptyState title="No student linked to your account" />
          ) : q.data && !q.data.placement ? (
            <EmptyState
              title="Not placed in a class yet"
              description="The timetable appears once the school places the student in a section."
            />
          ) : (
            <TimetableGrid slots={q.data?.slots ?? []} />
          )}
        </div>
      </DataCard>
    </div>
  );
}

function SectionWeek() {
  const can = useCan();
  const url = useListParams(KEYS);
  const sectionId = url.values.section;
  const [editing, setEditing] = useState<{
    day: number;
    period: number;
    slot: Slot | null;
  } | null>(null);
  const q = useQuery({
    queryKey: ["timetable", "section", sectionId],
    queryFn: () =>
      api.get<{ slots: Slot[] }>("/timetable", { query: { sectionId } }),
    enabled: Boolean(sectionId),
  });
  const editable = can("timetable:manage");

  return (
    <div className="space-y-4">
      <div className="w-full space-y-1.5 sm:w-80">
        <Label htmlFor="tt-section">Section</Label>
        <SectionSelect
          id="tt-section"
          value={sectionId}
          onChange={(v) => url.set({ section: v })}
          widePermission="section:read"
        />
      </div>
      {!sectionId ? (
        <DataCard>
          <EmptyState title="Pick a section to see its week" />
        </DataCard>
      ) : (
        <DataCard>
          <div className="p-3 sm:p-4">
            {q.isLoading ? (
              <div
                className="bg-muted h-64 animate-pulse rounded-lg"
                aria-busy="true"
              />
            ) : q.isError ? (
              <EmptyState
                title="This timetable could not be loaded."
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
              <TimetableGrid
                slots={q.data?.slots ?? []}
                onCell={
                  editable
                    ? (day, period, slot) => setEditing({ day, period, slot })
                    : undefined
                }
              />
            )}
          </div>
        </DataCard>
      )}
      {editable && editing ? (
        <SlotDrawer
          sectionId={sectionId}
          target={editing}
          slots={q.data?.slots ?? []}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </div>
  );
}

interface SlotValues {
  sectionId: string;
  dayOfWeek: number;
  period: number;
  startTime: string;
  endTime: string;
  subjectId?: string;
  teacherId?: string;
  room: string;
}

function SlotDrawer({
  sectionId,
  target,
  slots,
  onClose,
}: {
  sectionId: string;
  target: { day: number; period: number; slot: Slot | null };
  slots: Slot[];
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const subjects = useSubjects();
  const teachers = useTeachers();
  const s = target.slot;
  // A new period copies the times other days use for the same period.
  const sibling = slots.find((x) => x.period === target.period);
  const form = useForm<SlotValues>({
    resolver: schemaResolver(upsertTimetableSlotSchema),
    defaultValues: {
      sectionId,
      dayOfWeek: target.day,
      period: target.period,
      startTime:
        s?.startTime ??
        sibling?.startTime ??
        DEFAULT_TIMES[target.period - 1]?.[0] ??
        "08:00",
      endTime:
        s?.endTime ??
        sibling?.endTime ??
        DEFAULT_TIMES[target.period - 1]?.[1] ??
        "08:45",
      subjectId: s?.subject?._id ?? "",
      teacherId: s?.teacher?._id ?? "",
      room: s?.room ?? "",
    },
  });
  const done = () => {
    void qc.invalidateQueries({ queryKey: ["timetable"] });
    onClose();
  };
  const save = useMutation({
    mutationFn: (v: SlotValues) =>
      api.put("/timetable/slots", {
        ...v,
        subjectId: v.subjectId || null,
        teacherId: v.teacherId || null,
      }),
    onSuccess: () => {
      toast.success("Period saved.");
      done();
    },
    onError: (err) => {
      if (
        !applyServerErrors(err, form.setError, [
          "startTime",
          "endTime",
          "teacherId",
          "subjectId",
        ])
      ) {
        toast.error(errorMessage(err, "The period could not be saved."));
      }
    },
  });
  const remove = useMutation({
    mutationFn: () => api.delete(`/timetable/slots/${s!._id}`),
    onSuccess: () => {
      toast.success("Period cleared.");
      done();
    },
    onError: (err) =>
      toast.error(errorMessage(err, "The period could not be cleared.")),
  });
  const e = form.formState.errors;

  return (
    <FormDrawer
      open
      title={`${DAY_NAMES[target.day]} · period ${target.period}`}
      description="Subject, teacher and room for this period."
      onClose={onClose}
    >
      <form
        className="space-y-4"
        onSubmit={form.handleSubmit((v) => save.mutate(v))}
        noValidate
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Starts" htmlFor="tt-start" error={e.startTime?.message}>
            <Input id="tt-start" type="time" {...form.register("startTime")} />
          </Field>
          <Field label="Ends" htmlFor="tt-end" error={e.endTime?.message}>
            <Input id="tt-end" type="time" {...form.register("endTime")} />
          </Field>
        </div>
        <Field
          label="Subject"
          htmlFor="tt-subject"
          error={e.subjectId?.message}
        >
          {/* "Free period" / "No teacher" are "" -> undefined to the schema, null on save. */}
          <Select
            id="tt-subject"
            {...form.register("subjectId", { setValueAs: blankToUndefined })}
          >
            <option value="">Free period</option>
            {subjects.data.map((x) => (
              <option key={x._id} value={x._id}>
                {x.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="Teacher"
          htmlFor="tt-teacher"
          error={e.teacherId?.message}
          hint="A teacher can't be in two sections in the same period."
        >
          <Select
            id="tt-teacher"
            {...form.register("teacherId", { setValueAs: blankToUndefined })}
          >
            <option value="">No teacher</option>
            {teachers.data.map((t) => (
              <option key={t._id} value={t._id}>
                {t.firstName} {t.lastName}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Room" htmlFor="tt-room" error={e.room?.message}>
          <Input id="tt-room" placeholder="R3A" {...form.register("room")} />
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? "Saving..." : "Save period"}
          </Button>
          {s ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => remove.mutate()}
              disabled={remove.isPending}
            >
              <Trash2 /> Clear period
            </Button>
          ) : null}
        </div>
      </form>
    </FormDrawer>
  );
}
