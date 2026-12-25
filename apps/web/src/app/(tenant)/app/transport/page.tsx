"use client";

import { useState, type ReactElement } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Pencil, Plus, Trash2, UserMinus, Users } from "lucide-react";
import {
  createRouteSchema,
  updateRouteSchema,
} from "@fluxlearn/validation/operations";
import { api } from "@/lib/api_client";
import { applyServerErrors, errorMessage, schemaResolver } from "@/lib/form";
import { ignoreBlankRows } from "@/lib/blank_rows";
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

interface Stop {
  name: string;
  time: string;
}

interface RouteRow {
  _id: string;
  name: string;
  vehicleNumber: string;
  driverName: string;
  driverPhone: string;
  capacity: number;
  stops: Stop[];
  riders: number;
}

interface RiderRow {
  _id: string;
  studentId: string;
  name: string;
  admissionNumber: string;
  placement: string | null;
  stopName: string;
}

interface RouteValues {
  name: string;
  vehicleNumber: string;
  driverName: string;
  driverPhone: string;
  capacity: number;
  stops: Stop[];
}

export default function TransportPage(): ReactElement {
  const can = useCan();
  const manage = can("transport:manage");
  const qc = useQueryClient();
  const [editing, setEditing] = useState<RouteRow | "new" | null>(null);
  const [viewing, setViewing] = useState<RouteRow | null>(null);
  const [deleting, setDeleting] = useState<RouteRow | null>(null);

  const q = useQuery({
    queryKey: ["transport", "routes"],
    queryFn: () => api.get<RouteRow[]>("/transport/routes"),
  });
  const remove = useMutation({
    mutationFn: (route: RouteRow) =>
      api.delete(`/transport/routes/${route._id}`),
    onSuccess: () => {
      toast.success("Route removed.");
      setDeleting(null);
      void qc.invalidateQueries({ queryKey: ["transport"] });
    },
    onError: (err) => {
      toast.error(errorMessage(err, "The route could not be removed."));
      setDeleting(null);
    },
  });

  const columns: Column<RouteRow>[] = [
    {
      key: "route",
      header: "Route",
      render: (r) => (
        <span>
          <span className="font-medium">{r.name}</span>
          <span className="text-muted-foreground block text-xs">
            {r.vehicleNumber || "No vehicle number"}
          </span>
        </span>
      ),
    },
    {
      key: "driver",
      header: "Driver",
      render: (r) => (
        <span>
          {r.driverName || "—"}
          {r.driverPhone ? (
            <span className="text-muted-foreground block text-xs">
              {r.driverPhone}
            </span>
          ) : null}
        </span>
      ),
      hideOnMobile: true,
    },
    {
      key: "stops",
      header: "Stops",
      render: (r) => {
        if (r.stops.length === 0) return "—";
        const names = r.stops.slice(0, 3).map((s) => s.name);
        return (
          <span>
            {names.join(" · ")}
            {r.stops.length > 3 ? ` +${r.stops.length - 3}` : ""}
          </span>
        );
      },
      hideOnMobile: true,
    },
    {
      key: "riders",
      header: "Riders",
      render: (r) => (
        <StatusPill
          status={
            r.capacity > 0 && r.riders >= r.capacity ? "absent" : "present"
          }
          label={`${r.riders} / ${r.capacity}`}
        />
      ),
    },
    {
      key: "actions",
      header: "",
      render: (r) => (
        <RowActions
          label={r.name}
          actions={[
            {
              label: "Riders",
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
        title="Transport"
        description={
          manage
            ? "Bus routes, stops and the students who ride them."
            : "Bus routes, stops and who rides each one."
        }
      />
      <DataCard>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
          <p className="text-muted-foreground text-sm">
            {q.data
              ? `${q.data.length} route${q.data.length === 1 ? "" : "s"}`
              : "Routes"}
          </p>
          {manage ? (
            <Button size="sm" onClick={() => setEditing("new")}>
              <Plus aria-hidden /> Add route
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
              title="No bus routes yet"
              description={
                manage
                  ? "Add a route, its stops and capacity, then assign riders."
                  : "Routes appear once the school adds them."
              }
            />
          }
        />
      </DataCard>
      {editing ? (
        <RouteDrawer
          route={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      ) : null}
      {viewing ? (
        <RidersDrawer
          route={viewing}
          manage={manage}
          onClose={() => setViewing(null)}
        />
      ) : null}
      <ConfirmDialog
        open={deleting !== null}
        title={deleting ? `Remove ${deleting.name}?` : ""}
        description="Routes with riders assigned can't be removed."
        confirmLabel="Remove"
        pendingLabel="Removing..."
        pending={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting)}
        onClose={() => !remove.isPending && setDeleting(null)}
      />
    </div>
  );
}

function RouteDrawer({
  route,
  onClose,
}: {
  route: RouteRow | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const form = useForm<RouteValues>({
    resolver: ignoreBlankRows(
      schemaResolver<RouteValues>(
        route ? updateRouteSchema : createRouteSchema
      ),
      "stops",
      (stop) => stop.name.trim() === "" && stop.time.trim() === ""
    ),
    defaultValues: {
      name: route?.name ?? "",
      vehicleNumber: route?.vehicleNumber ?? "",
      driverName: route?.driverName ?? "",
      driverPhone: route?.driverPhone ?? "",
      capacity: route?.capacity ?? 40,
      stops:
        route && route.stops.length > 0
          ? route.stops.map((s) => ({ name: s.name, time: s.time }))
          : [{ name: "", time: "" }],
    },
    mode: "onTouched",
  });
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "stops",
  });
  const save = useMutation({
    mutationFn: (values: RouteValues) => {
      const body = route
        ? updateRouteSchema.parse(values)
        : createRouteSchema.parse(values);
      return route
        ? api.patch(`/transport/routes/${route._id}`, body)
        : api.post("/transport/routes", body);
    },
    onSuccess: () => {
      toast.success(route ? "Route saved." : "Route added.");
      void qc.invalidateQueries({ queryKey: ["transport"] });
      onClose();
    },
    onError: (err) => {
      const mapped = applyServerErrors(err, form.setError, [
        "name",
        "vehicleNumber",
        "driverName",
        "driverPhone",
        "capacity",
      ]);
      if (!mapped) {
        toast.error(errorMessage(err, "The route could not be saved."));
      }
    },
  });
  const e = form.formState.errors;
  const stopErrors = e.stops as
    | (
        { name?: { message?: string }; time?: { message?: string } } | undefined
      )[]
    | undefined;
  return (
    <FormDrawer
      open
      title={route ? "Edit route" : "Add route"}
      description="Stops are picked up in the morning; leave a blank stop row empty."
      onClose={onClose}
    >
      <form
        className="space-y-5"
        onSubmit={form.handleSubmit((v) => save.mutate(v))}
        noValidate
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Route name" htmlFor="tr-name" error={e.name?.message}>
            <Input
              id="tr-name"
              placeholder="North loop"
              {...form.register("name")}
            />
          </Field>
          <Field
            label="Vehicle number"
            htmlFor="tr-vehicle"
            error={e.vehicleNumber?.message}
          >
            <Input
              id="tr-vehicle"
              placeholder="BUS-12"
              {...form.register("vehicleNumber")}
            />
          </Field>
          <Field
            label="Driver name"
            htmlFor="tr-driver"
            error={e.driverName?.message}
          >
            <Input id="tr-driver" {...form.register("driverName")} />
          </Field>
          <Field
            label="Driver phone"
            htmlFor="tr-phone"
            error={e.driverPhone?.message}
          >
            <Input
              id="tr-phone"
              type="tel"
              inputMode="tel"
              {...form.register("driverPhone")}
            />
          </Field>
          <Field
            label="Seats"
            htmlFor="tr-capacity"
            error={e.capacity?.message}
          >
            <Input
              id="tr-capacity"
              type="number"
              min={0}
              max={200}
              {...form.register("capacity", { valueAsNumber: true })}
            />
          </Field>
        </div>
        <fieldset className="space-y-3">
          <legend className="text-sm font-semibold">Stops</legend>
          <div className="space-y-2">
            {fields.map((field, index) => (
              <div key={field.id} className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <Input
                    aria-label={`Stop ${index + 1} name`}
                    placeholder="Market Square"
                    {...form.register(`stops.${index}.name`)}
                  />
                  {stopErrors?.[index]?.name?.message ? (
                    <p className="text-destructive mt-1 text-xs">
                      {stopErrors[index]?.name?.message}
                    </p>
                  ) : null}
                </div>
                <Input
                  className="w-32 shrink-0"
                  type="time"
                  aria-label={`Stop ${index + 1} pickup time`}
                  {...form.register(`stops.${index}.time`)}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove stop ${index + 1}`}
                  onClick={() => remove(index)}
                >
                  <Trash2 aria-hidden />
                </Button>
              </div>
            ))}
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => append({ name: "", time: "" })}
          >
            <Plus aria-hidden /> Add stop
          </Button>
        </fieldset>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? "Saving..." : "Save"}
        </Button>
      </form>
    </FormDrawer>
  );
}

function RidersDrawer({
  route,
  manage,
  onClose,
}: {
  route: RouteRow;
  manage: boolean;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [person, setPerson] = useState<PickedPerson | null>(null);
  const [stopName, setStopName] = useState("");
  const q = useQuery({
    queryKey: ["transport", "riders", route._id],
    queryFn: () => api.get<RiderRow[]>(`/transport/routes/${route._id}/riders`),
  });
  const riders = q.data ?? [];
  const full = riders.length >= route.capacity;
  const assign = useMutation({
    mutationFn: () =>
      api.post<{ moved?: boolean }>(`/transport/routes/${route._id}/riders`, {
        studentId: person!._id,
        stopName,
      }),
    onSuccess: (res) => {
      toast.success(res?.moved ? "Rider moved." : "Rider assigned.");
      setPerson(null);
      setStopName("");
      void qc.invalidateQueries({ queryKey: ["transport"] });
    },
    onError: (err) =>
      toast.error(errorMessage(err, "The rider could not be assigned.")),
  });
  const release = useMutation({
    mutationFn: (rider: RiderRow) =>
      api.delete(`/transport/routes/${route._id}/riders/${rider._id}`),
    onSuccess: () => {
      toast.success("Rider removed from this route.");
      void qc.invalidateQueries({ queryKey: ["transport"] });
    },
    onError: (err) =>
      toast.error(errorMessage(err, "The rider could not be removed.")),
  });
  return (
    <FormDrawer
      open
      title={route.name}
      description={`${route.vehicleNumber || "No vehicle number"} · ${riders.length} of ${route.capacity} seats used`}
      onClose={onClose}
    >
      <div className="space-y-5">
        <section className="space-y-2">
          <h3 className="text-sm font-semibold">Riders</h3>
          {q.isLoading ? (
            <p className="text-muted-foreground text-sm">Loading riders...</p>
          ) : q.isError ? (
            <div className="space-y-2 text-sm" role="alert">
              <p>Riders could not be loaded.</p>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void q.refetch()}
              >
                Try again
              </Button>
            </div>
          ) : riders.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              No students are assigned to this route yet.
            </p>
          ) : (
            <ul className="divide-y rounded-md border">
              {riders.map((r) => (
                <li
                  key={r._id}
                  className="flex items-start justify-between gap-3 px-3 py-2 text-sm"
                >
                  <span className="min-w-0">
                    <span className="font-medium">{r.name}</span>
                    <span className="text-muted-foreground block text-xs">
                      {[r.admissionNumber, r.placement, r.stopName]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  {manage ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={release.isPending}
                      onClick={() => release.mutate(r)}
                    >
                      <UserMinus aria-hidden /> Remove
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
        {manage ? (
          <section className="space-y-3 border-t pt-4">
            <h3 className="text-sm font-semibold">Assign a student</h3>
            {full ? (
              <p className="text-muted-foreground text-sm">
                This route is full. Remove a rider or raise the capacity first.
              </p>
            ) : null}
            <Field label="Student" htmlFor="tr-rider">
              <PersonSearch
                id="tr-rider"
                kind="student"
                value={person}
                onChange={setPerson}
              />
            </Field>
            <Field label="Stop" htmlFor="tr-stop">
              <Select
                id="tr-stop"
                value={stopName}
                onChange={(e) => setStopName(e.target.value)}
              >
                <option value="">No stop selected</option>
                {route.stops.map((s) => (
                  <option key={s.name} value={s.name}>
                    {s.name}
                    {s.time ? ` · ${s.time}` : ""}
                  </option>
                ))}
              </Select>
            </Field>
            <Button
              disabled={!person || full || assign.isPending}
              onClick={() => assign.mutate()}
            >
              {assign.isPending ? "Assigning..." : "Assign rider"}
            </Button>
          </section>
        ) : null}
      </div>
    </FormDrawer>
  );
}
