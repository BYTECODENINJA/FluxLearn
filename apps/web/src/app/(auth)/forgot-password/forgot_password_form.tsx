"use client";

import { schemaResolver } from "@/lib/form";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import {
  forgotPasswordSchema,
  type ForgotPasswordInput,
} from "@fluxlearn/validation/auth";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api_client";

export function ForgotPasswordForm() {
  const [sent, setSent] = useState(false);
  const form = useForm<ForgotPasswordInput>({
    resolver: schemaResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
    mode: "onTouched",
  });

  async function onSubmit(values: ForgotPasswordInput) {
    try {
      await api.post<{ ok: true }>("/auth/forgot-password", values);
      toast.success(
        "If that email is registered, you'll receive a reset link shortly."
      );
      setSent(true);
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : "Something went wrong.";
      toast.error(message);
    }
  }

  if (sent) {
    return (
      <div className="border-border bg-card text-muted-foreground rounded-md border p-5 text-sm">
        Check your inbox for a reset link. The email says how long it stays
        valid.
      </div>
    );
  }

  return (
    <form
      onSubmit={form.handleSubmit(onSubmit)}
      className="space-y-5"
      noValidate
    >
      <Field
        label="Email"
        htmlFor="email"
        error={form.formState.errors.email?.message}
      >
        <Input
          id="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder="you@school.edu"
          className="h-11 rounded-xl"
          {...form.register("email")}
        />
      </Field>
      <Button
        type="submit"
        className="h-11 w-full rounded-xl"
        size="lg"
        disabled={form.formState.isSubmitting}
      >
        {form.formState.isSubmitting ? "Sending…" : "Send reset link"}
      </Button>
    </form>
  );
}
