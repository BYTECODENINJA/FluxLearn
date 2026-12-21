"use client";

import { schemaResolver } from "@/lib/form";
import { useForm } from "react-hook-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  systemSettingLocaleSchema,
  type SystemSettingLocaleInput,
} from "@fluxlearn/validation/admin";
import { api, ApiError } from "@/lib/api_client";
import { DataCard } from "@/components/data/data_card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export function LocaleForm({
  initial,
}: {
  initial: SystemSettingLocaleInput | undefined;
}) {
  const qc = useQueryClient();
  const form = useForm<SystemSettingLocaleInput>({
    resolver: schemaResolver(systemSettingLocaleSchema),
    defaultValues: initial ?? {
      defaultLocale: "en-US",
      defaultCurrency: "USD",
    },
    values: initial,
    mode: "onTouched",
  });

  const mutation = useMutation({
    mutationFn: (values: SystemSettingLocaleInput) =>
      api.patch<SystemSettingLocaleInput>("/platform/settings/locale", values),
    onSuccess: () => {
      toast.success("Locale defaults saved.");
      void qc.invalidateQueries({ queryKey: ["platform-settings"] });
    },
    onError: (err: unknown) =>
      toast.error(err instanceof ApiError ? err.message : "Could not save."),
  });

  return (
    <form onSubmit={form.handleSubmit((v) => mutation.mutate(v))}>
      <DataCard
        title="Locale & currency"
        description="Defaults applied to new schools. Each school can override these later."
      >
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <Field
            label="Default locale"
            htmlFor="defaultLocale"
            hint="BCP-47 tag, e.g. en-US"
            error={form.formState.errors.defaultLocale?.message}
          >
            <Input id="defaultLocale" {...form.register("defaultLocale")} />
          </Field>
          <Field
            label="Default currency"
            htmlFor="defaultCurrency"
            hint="ISO 4217 code, e.g. USD"
            error={form.formState.errors.defaultCurrency?.message}
          >
            <Input id="defaultCurrency" {...form.register("defaultCurrency")} />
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
