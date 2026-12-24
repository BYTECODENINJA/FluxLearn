"use client";

import { useForm } from "react-hook-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { INSTITUTION_TYPES } from "@fluxlearn/types/roles";
import { updateSchoolProfileSchema } from "@fluxlearn/validation/schools";
import { api } from "@/lib/api_client";
import { applyServerErrors, errorMessage, schemaResolver } from "@/lib/form";
import { useCan } from "@/components/permissions/can";
import { DataCard, EmptyState } from "@/components/data/data_card";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

interface SchoolProfile {
  _id: string;
  name: string;
  type: (typeof INSTITUTION_TYPES)[number];
  address: string;
  contactEmail: string;
  contactPhone: string;
  expectedStudentCount: number;
  locale: string;
  currency: string;
  status: string;
}

type Values = Omit<SchoolProfile, "_id" | "status">;
const FIELDS = [
  "name",
  "type",
  "address",
  "contactEmail",
  "contactPhone",
  "expectedStudentCount",
  "locale",
  "currency",
] as const;

const TYPE_LABEL: Record<string, string> = {
  school: "School",
  college: "College",
  institute: "Institute",
  coaching: "Coaching centre",
};

export function SchoolProfileCard() {
  const q = useQuery({
    queryKey: ["school-profile"],
    queryFn: () => api.get<SchoolProfile>("/schools/current"),
  });
  return (
    <DataCard
      title="School profile"
      description="Shown on receipts, payslips, report cards and emails."
    >
      {q.isLoading ? (
        <div className="grid gap-4 p-5 sm:grid-cols-2" aria-busy="true">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="bg-muted h-10 animate-pulse rounded-md" />
          ))}
        </div>
      ) : q.isError || !q.data ? (
        <EmptyState
          title="The school profile could not be loaded."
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
        <ProfileForm initial={q.data} />
      )}
    </DataCard>
  );
}

function ProfileForm({ initial }: { initial: SchoolProfile }) {
  const can = useCan();
  const editable = can("school:update:tenant");
  const qc = useQueryClient();
  const form = useForm<Values>({
    resolver: schemaResolver(updateSchoolProfileSchema),
    defaultValues: {
      name: initial.name,
      type: initial.type,
      address: initial.address,
      contactEmail: initial.contactEmail,
      contactPhone: initial.contactPhone,
      expectedStudentCount: initial.expectedStudentCount,
      locale: initial.locale,
      currency: initial.currency,
    },
  });
  const save = useMutation({
    mutationFn: (values: Values) => {
      // Send only what changed.
      const dirty = form.formState.dirtyFields;
      const patch = Object.fromEntries(
        FIELDS.filter((k) => dirty[k]).map((k) => [k, values[k]])
      );
      return api.patch<SchoolProfile>("/schools/current", patch);
    },
    onSuccess: (saved) => {
      toast.success("School profile saved.");
      qc.setQueryData(["school-profile"], saved);
      form.reset({
        name: saved.name,
        type: saved.type,
        address: saved.address,
        contactEmail: saved.contactEmail,
        contactPhone: saved.contactPhone,
        expectedStudentCount: saved.expectedStudentCount,
        locale: saved.locale,
        currency: saved.currency,
      });
    },
    onError: (err) => {
      if (!applyServerErrors(err, form.setError, FIELDS)) {
        toast.error(errorMessage(err, "Could not save the school profile."));
      }
    },
  });
  const e = form.formState.errors;

  return (
    <form
      className="grid gap-4 p-5 sm:grid-cols-2"
      onSubmit={form.handleSubmit((v) => save.mutate(v))}
      noValidate
    >
      <fieldset disabled={!editable || save.isPending} className="contents">
        <Field
          label="School name"
          htmlFor="sp-name"
          error={e.name?.message}
          className="sm:col-span-2"
        >
          <Input id="sp-name" {...form.register("name")} />
        </Field>
        <Field label="Type" htmlFor="sp-type" error={e.type?.message}>
          <Select id="sp-type" {...form.register("type")}>
            {INSTITUTION_TYPES.map((t) => (
              <option key={t} value={t}>
                {TYPE_LABEL[t] ?? t}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="Expected students"
          htmlFor="sp-count"
          error={e.expectedStudentCount?.message}
        >
          <Input
            id="sp-count"
            type="number"
            min={0}
            inputMode="numeric"
            {...form.register("expectedStudentCount", { valueAsNumber: true })}
          />
        </Field>
        <Field
          label="Address"
          htmlFor="sp-address"
          error={e.address?.message}
          className="sm:col-span-2"
        >
          <Input
            id="sp-address"
            autoComplete="street-address"
            {...form.register("address")}
          />
        </Field>
        <Field
          label="Contact email"
          htmlFor="sp-email"
          error={e.contactEmail?.message}
        >
          <Input
            id="sp-email"
            type="email"
            {...form.register("contactEmail")}
          />
        </Field>
        <Field
          label="Contact phone"
          htmlFor="sp-phone"
          error={e.contactPhone?.message}
        >
          <Input id="sp-phone" type="tel" {...form.register("contactPhone")} />
        </Field>
        <Field
          label="Locale"
          htmlFor="sp-locale"
          error={e.locale?.message}
          hint="Dates and numbers, e.g. en-US"
        >
          <Input id="sp-locale" {...form.register("locale")} />
        </Field>
        <Field
          label="Currency"
          htmlFor="sp-currency"
          error={e.currency?.message}
          hint="3-letter code, e.g. USD"
        >
          <Input
            id="sp-currency"
            maxLength={3}
            className="uppercase"
            {...form.register("currency")}
          />
        </Field>
      </fieldset>
      {editable ? (
        <div className="sm:col-span-2">
          <Button
            type="submit"
            disabled={save.isPending || !form.formState.isDirty}
          >
            {save.isPending ? "Saving…" : "Save changes"}
          </Button>
        </div>
      ) : (
        <p className="text-muted-foreground text-sm sm:col-span-2">
          Only the school admin can change these details.
        </p>
      )}
    </form>
  );
}
