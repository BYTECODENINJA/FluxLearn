"use client";

import { schemaResolver } from "@/lib/form";
import { useMemo } from "react";
import { useForm, useFieldArray } from "react-hook-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  systemSettingEmailTemplatesSchema,
  SYSTEM_EMAIL_TEMPLATE_KEYS,
  type SystemSettingEmailTemplatesInput,
  type SystemEmailTemplateKey,
} from "@fluxlearn/validation/admin";
import { api, ApiError } from "@/lib/api_client";
import { DataCard } from "@/components/data/data_card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";

const KEY_LABEL: Record<SystemEmailTemplateKey, string> = {
  invite: "Invite",
  welcome: "Welcome",
  password_reset: "Password reset",
  verify_email: "Verify email",
};

export function EmailTemplatesForm({
  initial,
}: {
  initial: SystemSettingEmailTemplatesInput | undefined;
}) {
  const qc = useQueryClient();

  // Always render all four template slots, pre-filled when present.
  const defaults = useMemo<SystemSettingEmailTemplatesInput>(() => {
    const byKey = new Map((initial?.templates ?? []).map((t) => [t.key, t]));
    return {
      templates: SYSTEM_EMAIL_TEMPLATE_KEYS.map(
        (key) => byKey.get(key) ?? { key, subject: "", body: "" }
      ),
    };
  }, [initial]);

  const form = useForm<SystemSettingEmailTemplatesInput>({
    resolver: schemaResolver(systemSettingEmailTemplatesSchema),
    defaultValues: defaults,
    values: defaults,
    mode: "onTouched",
  });

  const { fields } = useFieldArray({
    control: form.control,
    name: "templates",
  });

  const mutation = useMutation({
    mutationFn: (values: SystemSettingEmailTemplatesInput) =>
      api.patch<SystemSettingEmailTemplatesInput>(
        "/platform/settings/email_templates",
        values
      ),
    onSuccess: () => {
      toast.success("Email templates saved.");
      void qc.invalidateQueries({ queryKey: ["platform-settings"] });
    },
    onError: (err: unknown) =>
      toast.error(
        err instanceof ApiError ? err.message : "Could not save templates."
      ),
  });

  return (
    <form onSubmit={form.handleSubmit((v) => mutation.mutate(v))}>
      <DataCard
        title="Email templates"
        description="Override the subject and body of system-generated emails."
      >
        <div className="divide-border divide-y">
          {fields.map((field, i) => (
            <div key={field.id} className="space-y-3 p-5">
              <div className="text-xs font-semibold tracking-wide uppercase">
                {KEY_LABEL[field.key]}
              </div>
              <input
                type="hidden"
                value={field.key}
                {...form.register(`templates.${i}.key`)}
              />
              <Field
                label="Subject"
                htmlFor={`subject-${i}`}
                error={form.formState.errors.templates?.[i]?.subject?.message}
              >
                <Input
                  id={`subject-${i}`}
                  {...form.register(`templates.${i}.subject`)}
                />
              </Field>
              <Field
                label="Body"
                htmlFor={`body-${i}`}
                hint="Plain text or HTML. Use {{firstName}}, {{link}} as placeholders."
                error={form.formState.errors.templates?.[i]?.body?.message}
              >
                <Textarea
                  id={`body-${i}`}
                  className="min-h-32"
                  {...form.register(`templates.${i}.body`)}
                />
              </Field>
            </div>
          ))}
        </div>
        <div className="border-border flex justify-end border-t px-5 py-3">
          <Button type="submit" size="sm" disabled={mutation.isPending}>
            {mutation.isPending ? "Saving..." : "Save templates"}
          </Button>
        </div>
      </DataCard>
    </form>
  );
}
