"use client";

import { useState, type ReactElement } from "react";
import { useForm } from "react-hook-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Pencil, Plus, Trash2, UserMinus, Users } from "lucide-react";
import {
  createRoomSchema,
  updateRoomSchema,
} from "@fluxlearn/validation/operations";
import { api } from "@/lib/api_client";
import { formatDate } from "@/lib/format";
import { applyServerErrors, errorMessage, schemaResolver } from "@/lib/form";
import { useCan } from "@/components/permissions/can";
import { PageHeader } from "@/components/layout/page_header";
import { FormDrawer } from "@/components/layout/form_drawer";
import { ConfirmDialog } from "@/components/layout/confirm_dialog";
import { DataCard, EmptyState } from "@/components/data/data_card";
import { SimpleTable, type Column } from "@/components/data/simple_table";
import { RowActions } from "@/components/data/row_actions";
import { StatusPill } from "@/components/records/status_pil";
import {
  PersonSearch,
  type PickedPerson,
} from "@/components/operations/person_search";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

type Gender = "boys" | "girls" | "mixed";

interface RoomRow {
  _id: string;
  building: string;
  roomNumber: string;
  floor: string;
  gender: Gender;
  capacity: number;
  occupied: number;
}

interface OccupantRow {
  _id: string;
  studentId: string;
  name: string;
  admissionNumber: string;
  placement: string | null;
  allocatedAt: string;
}

interface RoomValues {
  building: string;
  roomNumber: string;
  floor: string;
  gender: Gender;
  capacity: number;
}

const GENDER_LABEL: Record<Gender, string> = {
  boys: "Boys",
  girls: "Girls",
  mixed: "Mixed",
};

export default function HostelPage(): ReactElement {
  const can = useCan();
  const manage = can("hostel:manage");
  const qc = useQueryClient();
  const [editing, setEditing] = useState<RoomRow | "new" | null>(null);
  const [viewing, setViewing] = useState<RoomRow | null>(null);
  const [deleting, setDeleting] = useState<RoomRow | null>(null);

  const q = useQuery({
    queryKey: ["hostel", "rooms"],
    queryFn: () => api.get<RoomRow[]>("/hostel/rooms"),
  });
  const remove = useMutation({
    mutationFn: (room: RoomRow) => api.delete(`/hostel/rooms/${room._id}`),
    onSuccess: () => {
      toast.success("Room removed.");
      setDeleting(null);
      void qc.invalidateQueries({ queryKey: ["hostel"] });
    },
    onError: (err) => {
      toast.error(errorMessage(err, "The room could not be removed."));
      setDeleting(null);
    },
  });

  const columns: Column<RoomRow>[] = [
    {
      key: "room",
      header: "Room",
      render: (r) => (
        <span>
          <span className="font-medium">
            {r.building} · {r.roomNumber}
          </span>
          <span className="text-muted-foreground block text-xs">
            {r.floor || "No floor"}
          </span>
        </span>
      ),
    },
    {
      key: "gender",
      header: "For",
      render: (r) => GENDER_LABEL[r.gender],
    },
    {
      key: "beds",
      header: "Beds",
      render: (r) => (
        <StatusPill
          status={r.occupied >= r.capacity ? "absent" : "present"}
          label={`${r.occupied} / ${r.capacity}`}
        />
      ),
    },
    {
      key: "actions",
      header: "",
      render: (r) => (
        <RowActions
          label={`${r.building} ${r.roomNumber}`}
          actions={[
            {
              label: "Occupants",
              icon: Users,
              onSelect: () => setViewing(r),
            },
            {
              label: "Edit",
              icon: Pencil,
              onSelect: () => setEditing(r),
              hidden: !manage,
            },
            {
              label: "Remove",
              icon: Trash2,
              destructive: true,
              onSelect: () => setDeleting(r),
              hidden: !manage,
            },
          ]}
        />
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Hostel"
        description="Boarding rooms and who sleeps in each."
      />
      <DataCard>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
          <p className="text-muted-foreground text-sm">
            {q.data
              ? `${q.data.length} room${q.data.length === 1 ? "" : "s"}`
              : "Rooms"}
          </p>
          {manage ? (
            <Button size="sm" onClick={() => setEditing("new")}>
              <Plus aria-hidden /> Add room
            </Button>
          ) : null}
        </div>
        <SimpleTable
          rows={q.data}
          columns={columns}
          isLoading={q.isLoading}
          isError={q.isError}
          onRetry={() => void q.refetch()}
          empty={
            <EmptyState
              title="No hostel rooms yet"
              description={
                manage
                  ? "Add a room and its beds, then allocate students."
                  : "Rooms appear once the school adds them."
              }
            />
          }
        />
      </DataCard>
      {editing ? (
        <RoomDrawer
          room={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      ) : null}
      {viewing ? (
        <OccupantsDrawer
          room={viewing}
          manage={manage}
          onClose={() => setViewing(null)}
        />
      ) : null}
      <ConfirmDialog
        open={deleting !== null}
        title={
          deleting ? `Remove ${deleting.building} ${deleting.roomNumber}?` : ""
        }
        description="Rooms with students still living in them can't be removed."
        confirmLabel="Remove"
        pendingLabel="Removing..."
        pending={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting)}
        onClose={() => !remove.isPending && setDeleting(null)}
      />
    </div>
  );
}

function RoomDrawer({
  room,
  onClose,
}: {
  room: RoomRow | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const form = useForm<RoomValues>({
    resolver: schemaResolver<RoomValues>(
      room ? updateRoomSchema : createRoomSchema
    ),
    defaultValues: {
      building: room?.building ?? "",
      roomNumber: room?.roomNumber ?? "",
      floor: room?.floor ?? "",
      gender: room?.gender ?? "mixed",
      capacity: room?.capacity ?? 4,
    },
    mode: "onTouched",
  });
  const save = useMutation({
    mutationFn: (values: RoomValues) => {
      const body = room
        ? updateRoomSchema.parse(values)
        : createRoomSchema.parse(values);
      return room
        ? api.patch(`/hostel/rooms/${room._id}`, body)
        : api.post("/hostel/rooms", body);
    },
    onSuccess: () => {
      toast.success(room ? "Room saved." : "Room added.");
      void qc.invalidateQueries({ queryKey: ["hostel"] });
      onClose();
    },
    onError: (err) => {
      const mapped = applyServerErrors(err, form.setError, [
        "building",
        "roomNumber",
        "floor",
        "gender",
        "capacity",
      ]);
      if (!mapped) {
        toast.error(errorMessage(err, "The room could not be saved."));
      }
    },
  });
  const e = form.formState.errors;
  return (
    <FormDrawer
      open
      title={room ? "Edit room" : "Add room"}
      description="Beds are counted from students living in the room."
      onClose={onClose}
    >
      <form
        className="space-y-5"
        onSubmit={form.handleSubmit((v) => save.mutate(v))}
        noValidate
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Building"
            htmlFor="hs-building"
            error={e.building?.message}
          >
            <Input
              id="hs-building"
              placeholder="Nile House"
              {...form.register("building")}
            />
          </Field>
          <Field
            label="Room number"
            htmlFor="hs-number"
            error={e.roomNumber?.message}
          >
            <Input
              id="hs-number"
              placeholder="204"
              {...form.register("roomNumber")}
            />
          </Field>
          <Field label="Floor" htmlFor="hs-floor" error={e.floor?.message}>
            <Input
              id="hs-floor"
              placeholder="Second floor"
              {...form.register("floor")}
            />
          </Field>
          <Field label="For" htmlFor="hs-gender" error={e.gender?.message}>
            <Select id="hs-gender" {...form.register("gender")}>
              <option value="mixed">Mixed</option>
              <option value="boys">Boys</option>
              <option value="girls">Girls</option>
            </Select>
          </Field>
          <Field label="Beds" htmlFor="hs-beds" error={e.capacity?.message}>
            <Input
              id="hs-beds"
              type="number"
              min={1}
              max={50}
              {...form.register("capacity", { valueAsNumber: true })}
            />
          </Field>
        </div>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? "Saving..." : "Save"}
        </Button>
      </form>
    </FormDrawer>
  );
}

function OccupantsDrawer({
  room,
  manage,
  onClose,
}: {
  room: RoomRow;
  manage: boolean;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [person, setPerson] = useState<PickedPerson | null>(null);
  const q = useQuery({
    queryKey: ["hostel", "occupants", room._id],
    queryFn: () =>
      api.get<OccupantRow[]>(`/hostel/rooms/${room._id}/occupants`),
  });
  const occupants = q.data ?? [];
  const full = occupants.length >= room.capacity;
  const allocate = useMutation({
    mutationFn: () =>
      api.post<{ moved?: boolean }>(`/hostel/rooms/${room._id}/occupants`, {
        studentId: person!._id,
      }),
    onSuccess: (res) => {
      toast.success(res?.moved ? "Student moved in." : "Bed allocated.");
      setPerson(null);
      void qc.invalidateQueries({ queryKey: ["hostel"] });
    },
    onError: (err) =>
      toast.error(errorMessage(err, "The bed could not be allocated.")),
  });
  const vacate = useMutation({
    mutationFn: (occupant: OccupantRow) =>
      api.post(`/hostel/rooms/${room._id}/occupants/${occupant._id}/vacate`),
    onSuccess: () => {
      toast.success("Student vacated the room.");
      void qc.invalidateQueries({ queryKey: ["hostel"] });
    },
    onError: (err) =>
      toast.error(errorMessage(err, "The room could not be vacated.")),
  });
  return (
    <FormDrawer
      open
      title={`${room.building} · ${room.roomNumber}`}
      description={`${GENDER_LABEL[room.gender]} · ${occupants.length} of ${room.capacity} beds used`}
      onClose={onClose}
    >
      <div className="space-y-5">
        <section className="space-y-2">
          <h3 className="text-sm font-semibold">Occupants</h3>
          {q.isLoading ? (
            <p className="text-muted-foreground text-sm">
              Loading occupants...
            </p>
          ) : q.isError ? (
            <div className="space-y-2 text-sm" role="alert">
              <p>Occupants could not be loaded.</p>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void q.refetch()}
              >
                Try again
              </Button>
            </div>
          ) : occupants.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              No students live in this room yet.
            </p>
          ) : (
            <ul className="divide-y rounded-md border">
              {occupants.map((o) => (
                <li
                  key={o._id}
                  className="flex items-start justify-between gap-3 px-3 py-2 text-sm"
                >
                  <span className="min-w-0">
                    <span className="font-medium">{o.name}</span>
                    <span className="text-muted-foreground block text-xs">
                      {[o.admissionNumber, o.placement]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                    <span className="text-muted-foreground block text-xs">
                      Since {formatDate(o.allocatedAt)}
                    </span>
                  </span>
                  {manage ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={vacate.isPending}
                      onClick={() => vacate.mutate(o)}
                    >
                      <UserMinus aria-hidden /> Vacate
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
        {manage ? (
          <section className="space-y-3 border-t pt-4">
            <h3 className="text-sm font-semibold">Allocate a bed</h3>
            {full ? (
              <p className="text-muted-foreground text-sm">
                This room is full. Vacate a bed or raise the capacity first.
              </p>
            ) : null}
            <Field label="Student" htmlFor="hs-student">
              <PersonSearch
                id="hs-student"
                kind="student"
                value={person}
                onChange={setPerson}
              />
            </Field>
            <Button
              disabled={!person || full || allocate.isPending}
              onClick={() => allocate.mutate()}
            >
              {allocate.isPending ? "Allocating..." : "Allocate bed"}
            </Button>
          </section>
        ) : null}
      </div>
    </FormDrawer>
  );
}
