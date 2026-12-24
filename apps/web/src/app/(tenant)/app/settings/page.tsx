"use client";

import { schemaResolver } from "@/lib/form";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  initiateAdminTransferSchema,
  type InitiateAdminTransferInput,
} from "@fluxlearn/validation/admin";
import { api, ApiError } from "@/lib/api_client";
import { PageHeader } from "@/components/layout/page_header";
import { DataCard } from "@/components/data/data_card";
import { Can } from "@/components/permissions/can";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { SchoolProfileCard } from "@/components/school/school_profile_form";

export default function SettingsPage() {
  return (
    <div className="space-y-8">
      <PageHeader
        title="School settings"
        description="School details and admin transfer. Your own account lives in My profile."
      />

      <SchoolProfileCard />

      <Can permission="school:update:tenant">
        <DataCard title="Transfer admin role">
          <div className="p-5">
            <p className="text-muted-foreground mb-4 text-sm">
              Nominate another existing user from your school to become the
              school admin. They&apos;ll receive an email with a link to accept
              it.
            </p>
            <TransferForm />
          </div>
        </DataCard>
      </Can>
    </div>
  );
}

function TransferForm() {
  const [sent, setSent] = useState(false);
  const form = useForm<InitiateAdminTransferInput>({
    resolver: schemaResolver(initiateAdminTransferSchema),
    defaultValues: { targetEmail: "" },
    mode: "onTouched",
  });

  const mutation = useMutation({
    mutationFn: (input: InitiateAdminTransferInput) =>
      api.post<{ ok: true }>("/admin-transfer/initiate", input),
    onSuccess: () => {
      toast.success("Transfer email sent.");
      setSent(true);
      form.reset({ targetEmail: "" });
    },
    onError: (err: unknown) =>
      toast.error(
        err instanceof ApiError ? err.message : "Could not initiate transfer."
      ),
  });

  if (sent) {
    return (
      <div className="border-success/30 bg-success/5 text-success rounded-md border px-3 py-2 text-sm">
        Transfer email sent. The new admin must accept before the link in it
        expires.
      </div>
    );
  }

  return (
    <form
      onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
      className="space-y-4"
      noValidate
    >
      <Field
        label="Target user's email"
        htmlFor="targetEmail"
        error={form.formState.errors.targetEmail?.message}
      >
        <Input
          id="targetEmail"
          type="email"
          autoComplete="email"
          {...form.register("targetEmail")}
        />
      </Field>
      <Button type="submit" disabled={mutation.isPending}>
        {mutation.isPending ? "Sending..." : "Send transfer email"}
      </Button>
    </form>
  );
}
