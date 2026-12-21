"use client";

import { schemaResolver } from "@/lib/form";
import { useForm } from "react-hook-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  systemSettingBrandingSchema,
  type SystemSettingBrandingInput,
} from "@fluxlearn/validation/admin";
import { api, ApiError } from "@/lib/api_client";
import { DataCard } from "@/components/data/data_card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export function BrandingForm({
  initial,
}: {
  initial: SystemSettingBrandingInput | undefined;
}) {
  const qc = useQueryClient();
  const form = useForm<SystemSettingBrandingInput>({
    resolver: schemaResolver(systemSettingBrandingSchema),
    defaultValues: initial ?? {
      platformName: "fluxlearn",
      supportEmail: "",
      logoUrl: null,
    },
    values: initial,
    mode: "onTouched",
  });

  const mutation = useMutation({
    mutationFn: (values: SystemSettingBrandingInput) =>
      api.patch<SystemSettingBrandingInput>(
        "/platform/settings/branding",
        values
      ),
    onSuccess: () => {
      toast.success("Branding saved.");
      void qc.invalidateQueries({ queryKey: ["platform-settings"] });
    },
    onError: (err: unknown) =>
      toast.error(
        err instanceof ApiError ? err.message : "Could not save branding."
      ),
  });

  return (
    <form
      onSubmit={form.handleSubmit((v) =>
        mutation.mutate({ ...v, logoUrl: v.logoUrl?.trim() || null })
      )}
    >
      <DataCard
        title="Branding"
        description="Public-facing platform name and contact info used in emails and the header."
      >
        <div className="space-y-4 p-5">
          <Field
            label="Platform name"
            htmlFor="platformName"
            error={form.formState.errors.platformName?.message}
          >
            <Input id="platformName" {...form.register("platformName")} />
          </Field>
          <Field
            label="Support email"
            htmlFor="supportEmail"
            error={form.formState.errors.supportEmail?.message}
          >
            <Input
              id="supportEmail"
              type="email"
              {...form.register("supportEmail")}
            />
          </Field>
          <Field
            label="Logo URL"
            htmlFor="logoUrl"
            hint="Absolute URL to a square logo (PNG/SVG). Leave blank to use the default fluxlearn mark."
            error={form.formState.errors.logoUrl?.message}
          >
            <Input
              id="logoUrl"
              type="url"
              placeholder="https://..."
              {...form.register("logoUrl")}
            />
          </Field>
        </div>
        <div className="border-border flex justify-end border-t px-5 py-3">
          <Button type="submit" size="sm" disabled={mutation.isPending}>
            {mutation.isPending ? "Saving..." : "Save"}
          </Button>
        </div>
      </DataCard>
    </form>
  );
}
