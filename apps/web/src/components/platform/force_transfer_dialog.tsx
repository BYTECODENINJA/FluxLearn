"use client";

// The super admin moves school ownership when the current admin
// is unavailable. The new owner must already be a member of the school.

import { useForm } from "react-hook-form";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  forceAdminTransferSchema,
  type ForceAdminTransferInput,
} from "@fluxlearn/validation/admin";
import { api } from "@/lib/api_client";
import { applyServerErrors, errorMessage, schemaResolver } from "@/lib/form";
import { FormDrawer } from "@/components/layout/form_drawer";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export function ForceTransferDrawer({
  open,
  schoolId,
  schoolName,
  onClose,
  onDone,
}: {
  open: boolean;
  schoolId: string;
  schoolName: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const form = useForm<ForceAdminTransferInput>({
    resolver: schemaResolver(forceAdminTransferSchema),
    defaultValues: { targetEmail: "", reason: "" },
  });
  const mutation = useMutation({
    mutationFn: (v: ForceAdminTransferInput) =>
      api.post(`/platform/schools/${schoolId}/force-admin-transfer`, v),
    onSuccess: () => {
      toast.success("Ownership transferred.");
      form.reset();
      onDone();
    },
    onError: (err) => {
      if (!applyServerErrors(err, form.setError, ["targetEmail", "reason"])) {
        toast.error(errorMessage(err, "The transfer could not be completed."));
      }
    },
  });
  const e = form.formState.errors;

  return (
    <FormDrawer
      open={open}
      title="Force admin transfer"
      description={`Make another member the admin of ${schoolName}. The current admin loses the role immediately; no email confirmation is needed.`}
      onClose={onClose}
    >
      <form
        className="space-y-4"
        onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
        noValidate
      >
        <Field
          label="New admin's email"
          htmlFor="ft-email"
          error={e.targetEmail?.message}
          hint="They must already be a member of this school."
        >
          <Input
            id="ft-email"
            type="email"
            autoComplete="off"
            {...form.register("targetEmail")}
          />
        </Field>
        <Field
          label="Reason"
          htmlFor="ft-reason"
          error={e.reason?.message}
          hint="Kept in the audit log."
        >
          <Textarea
            id="ft-reason"
            rows={3}
            placeholder="Previous admin left the school and can't be reached."
            {...form.register("reason")}
          />
        </Field>
        <Button
          type="submit"
          variant="destructive"
          disabled={mutation.isPending}
        >
          {mutation.isPending ? "Transferring…" : "Transfer ownership"}
        </Button>
      </form>
    </FormDrawer>
  );
}
