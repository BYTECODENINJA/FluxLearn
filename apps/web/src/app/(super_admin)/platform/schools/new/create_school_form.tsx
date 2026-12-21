"use client";

import { schemaResolver } from "@/lib/form";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import { useForm } from "react-hook-form";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  createSchoolBySuperAdminSchema,
  type CreateSchoolBySuperAdminInput,
} from "@fluxlearn/validation/admin";
import { api, ApiError } from "@/lib/api_client";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { PasswordInput } from "@/components/ui/password_input";
import { Button } from "@/components/ui/button";
import { DataCard } from "@/components/data/data_card";

type FormValues = CreateSchoolBySuperAdminInput;

export function CreateSchoolForm() {
  const router = useRouter();
  const qc = useQueryClient();
  const [serverError, setServerError] = useState<string | null>(null);
  const [setPassword, setSetPassword] = useState(false);

  const form = useForm<FormValues>({
    resolver: schemaResolver(createSchoolBySuperAdminSchema),
    defaultValues: {
      institutionName: "",
      institutionType: "school",
      address: "",
      contactEmail: "",
      contactPhone: "",
      expectedStudentCount: 0,
      locale: "en-US",
      currency: "USD",
      owner: { firstName: "", lastName: "", email: "" },
    },
    mode: "onTouched",
  });

  async function onSubmit(values: FormValues) {
    setServerError(null);
    try {
      const payload: FormValues = {
        ...values,
        owner: setPassword
          ? values.owner
          : {
              firstName: values.owner.firstName,
              lastName: values.owner.lastName,
              email: values.owner.email,
            },
      };
      const data = await api.post<{ school: { id: string; name: string } }>(
        "/platform/schools",
        payload
      );
      toast.success(`${data.school.name} created.`);
      void qc.invalidateQueries({ queryKey: ["platform-schools"] });
      void qc.invalidateQueries({ queryKey: ["platform-stats"] });
      router.push("/platform/schools" as Route);
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : "Something went wrong.";
      setServerError(msg);
      toast.error(msg);
    }
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
      <DataCard
        title="School"
        description="Public-facing details for this institution."
      >
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <Field
            label="Institution name"
            htmlFor="institutionName"
            error={form.formState.errors.institutionName?.message}
            className="sm:col-span-2"
          >
            <Input
              id="institutionName"
              autoComplete="organization"
              {...form.register("institutionName")}
            />
          </Field>
          <Field
            label="Type"
            htmlFor="institutionType"
            error={form.formState.errors.institutionType?.message}
          >
            <Select id="institutionType" {...form.register("institutionType")}>
              <option value="school">School</option>
              <option value="college">College</option>
              <option value="institute">Institute</option>
              <option value="coaching">Coaching</option>
            </Select>
          </Field>
          <Field
            label="Expected students"
            htmlFor="expectedStudentCount"
            error={form.formState.errors.expectedStudentCount?.message}
          >
            <Input
              id="expectedStudentCount"
              type="number"
              min={0}
              {...form.register("expectedStudentCount", {
                valueAsNumber: true,
              })}
            />
          </Field>
          <Field
            label="Address"
            htmlFor="address"
            error={form.formState.errors.address?.message}
            className="sm:col-span-2"
          >
            <Input
              id="address"
              autoComplete="street-address"
              {...form.register("address")}
            />
          </Field>
          <Field
            label="Contact email"
            htmlFor="contactEmail"
            error={form.formState.errors.contactEmail?.message}
          >
            <Input
              id="contactEmail"
              type="email"
              {...form.register("contactEmail")}
            />
          </Field>
          <Field
            label="Contact phone"
            htmlFor="contactPhone"
            error={form.formState.errors.contactPhone?.message}
          >
            <Input
              id="contactPhone"
              type="tel"
              {...form.register("contactPhone")}
            />
          </Field>
          <Field
            label="Locale"
            htmlFor="locale"
            hint="e.g. en-US, fr-FR"
            error={form.formState.errors.locale?.message}
          >
            <Input id="locale" {...form.register("locale")} />
          </Field>
          <Field
            label="Currency"
            htmlFor="currency"
            hint="ISO 4217, e.g. USD"
            error={form.formState.errors.currency?.message}
          >
            <Input id="currency" {...form.register("currency")} />
          </Field>
        </div>
      </DataCard>

      <DataCard
        title="School admin owner"
        description="A school_admin account is created and emailed a password-setup link."
      >
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <Field
            label="First name"
            htmlFor="ownerFirstName"
            error={form.formState.errors.owner?.firstName?.message}
          >
            <Input
              id="ownerFirstName"
              autoComplete="given-name"
              {...form.register("owner.firstName")}
            />
          </Field>
          <Field
            label="Last name"
            htmlFor="ownerLastName"
            error={form.formState.errors.owner?.lastName?.message}
          >
            <Input
              id="ownerLastName"
              autoComplete="family-name"
              {...form.register("owner.lastName")}
            />
          </Field>
          <Field
            label="Email"
            htmlFor="ownerEmail"
            error={form.formState.errors.owner?.email?.message}
            className="sm:col-span-2"
          >
            <Input
              id="ownerEmail"
              type="email"
              autoComplete="off"
              {...form.register("owner.email")}
            />
          </Field>
          <div className="sm:col-span-2">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={setPassword}
                onChange={(e) => setSetPassword(e.target.checked)}
                className="size-4 rounded"
              />
              Set an initial password (otherwise a setup link is emailed)
            </label>
          </div>
          {setPassword ? (
            <Field
              label="Initial password"
              htmlFor="ownerPassword"
              error={form.formState.errors.owner?.password?.message}
              hint="At least 8 chars, with upper, lower, and a digit."
              className="sm:col-span-2"
            >
              <PasswordInput
                id="ownerPassword"
                autoComplete="new-password"
                {...form.register("owner.password")}
              />
            </Field>
          ) : null}
        </div>
      </DataCard>

      {serverError ? (
        <div className="border-danger/30 bg-danger/10 text-danger rounded-md border px-4 py-3 text-sm">
          {serverError}
        </div>
      ) : null}

      <div className="flex items-center justify-end gap-2">
        <Button
          type="button"
          variant="ghost"
          onClick={() => router.back()}
          disabled={form.formState.isSubmitting}
        >
          Cancel
        </Button>
        <Button type="submit" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting ? "Creating…" : "Create school"}
        </Button>
      </div>
    </form>
  );
}
