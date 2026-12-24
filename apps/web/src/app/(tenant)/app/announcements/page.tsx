"use client";

import { useForm } from "react-hook-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Megaphone } from "lucide-react";
import {
  ANNOUNCEMENT_AUDIENCES,
  announceSchema,
  type AnnouncementAudience,
} from "@fluxlearn/validation/admin";
import { api } from "@/lib/api_client";
import { applyServerErrors, errorMessage, schemaResolver } from "@/lib/form";
import { formatDate } from "@/lib/format";
import { PageHeader } from "@/components/layout/page_header";
import { DataCard, EmptyState } from "@/components/data/data_card";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

const AUDIENCE_LABEL: Record<AnnouncementAudience, string> = {
  school_admin: "School admin",
  principal: "Principal",
  vice_principal: "Vice principal",
  teacher: "Teachers",
  accountant: "Accountants",
  staff: "Staff",
  parent: "Parents",
  student: "Students",
};

interface Values {
  title: string;
  body: string;
  audience: AnnouncementAudience[];
  sendEmail: boolean;
}

interface Sent {
  _id: string;
  title: string;
  body: string;
  audience: AnnouncementAudience[];
  recipients: number;
  email: boolean;
  sentAt: string;
  sentBy: string | null;
}

export default function AnnouncementsPage() {
  const qc = useQueryClient();
  const history = useQuery({
    queryKey: ["announcements"],
    queryFn: () =>
      api.get<Sent[]>("/notifications/announcements", {
        query: { pageSize: 20 },
      }),
  });
  const form = useForm<Values>({
    resolver: schemaResolver(announceSchema),
    defaultValues: {
      title: "",
      body: "",
      audience: ["teacher", "parent", "student", "staff"],
      sendEmail: false,
    },
  });

  const send = useMutation({
    mutationFn: (v: Values) =>
      api.post<{ recipients: number }>("/notifications/announce", v),
    onSuccess: (d) => {
      toast.success(
        `Sent to ${d.recipients} ${d.recipients === 1 ? "person" : "people"}.`
      );
      form.reset();
      void qc.invalidateQueries({ queryKey: ["announcements"] });
      void qc.invalidateQueries({ queryKey: ["notifications"] });
    },
    onError: (err) => {
      if (
        !applyServerErrors(err, form.setError, ["title", "body", "audience"])
      ) {
        toast.error(errorMessage(err, "The announcement could not be sent."));
      }
    },
  });
  const e = form.formState.errors;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Announcements"
        description="Send a notice to everyone in the roles you choose."
      />
      <div className="grid gap-6 xl:grid-cols-5">
        <DataCard title="New announcement" className="xl:col-span-2">
          <form
            className="space-y-4 p-5"
            onSubmit={form.handleSubmit((v) => send.mutate(v))}
            noValidate
          >
            <Field label="Title" htmlFor="a-title" error={e.title?.message}>
              <Input
                id="a-title"
                placeholder="School closed on Friday"
                {...form.register("title")}
              />
            </Field>
            <Field label="Message" htmlFor="a-body" error={e.body?.message}>
              <Textarea id="a-body" rows={6} {...form.register("body")} />
            </Field>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Send to</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {ANNOUNCEMENT_AUDIENCES.map((a) => (
                  <label
                    key={a}
                    className="hover:bg-muted flex min-h-10 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm"
                  >
                    <Checkbox value={a} {...form.register("audience")} />
                    {AUDIENCE_LABEL[a]}
                  </label>
                ))}
              </div>
              {e.audience ? (
                <p className="text-destructive text-sm">
                  Choose at least one group.
                </p>
              ) : null}
            </fieldset>
            <label className="flex items-start gap-2 text-sm">
              <Checkbox className="mt-0.5" {...form.register("sendEmail")} />
              <span>
                Also send by email
                <span className="text-muted-foreground block text-xs">
                  Everyone always gets it in their fluxlearn notifications.
                </span>
              </span>
            </label>
            <Button type="submit" disabled={send.isPending}>
              <Megaphone /> {send.isPending ? "Sending…" : "Send announcement"}
            </Button>
          </form>
        </DataCard>
        <DataCard
          title="Sent"
          description="Most recent first."
          className="xl:col-span-3"
        >
          {history.isLoading ? (
            <div className="space-y-3 p-5" aria-busy="true">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="bg-muted h-16 animate-pulse rounded-lg"
                />
              ))}
            </div>
          ) : history.isError ? (
            <EmptyState
              title="Sent announcements could not be loaded."
              action={
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void history.refetch()}
                >
                  Try again
                </Button>
              }
            />
          ) : !history.data || history.data.length === 0 ? (
            <EmptyState
              title="Nothing sent yet"
              description="Announcements you send appear here."
            />
          ) : (
            <ul className="divide-y">
              {history.data.map((a) => (
                <li key={a._id} className="space-y-1 px-5 py-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-medium">{a.title}</p>
                    <span className="text-muted-foreground text-xs">
                      {formatDate(a.sentAt)}
                      {a.sentBy ? ` · ${a.sentBy}` : ""}
                    </span>
                  </div>
                  <p className="text-muted-foreground line-clamp-3 text-sm whitespace-pre-line">
                    {a.body}
                  </p>
                  <p className="text-muted-foreground text-xs">
                    {a.recipients} recipients ·{" "}
                    {a.audience.map((x) => AUDIENCE_LABEL[x]).join(", ")}
                    {a.email ? " · email" : ""}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </DataCard>
      </div>
    </div>
  );
}
