"use client";

import { schemaResolver } from "@/lib/form";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import {
  resetPasswordSchema,
  type ResetPasswordInput,
} from "@fluxlearn/validation/auth";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { PasswordStrength } from "@/components/ui/password_strength";
import { api, ApiError } from "@/lib/api_client";

export function ResetPasswordForm() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const [serverError, setServerError] = useState<string | null>(null);

  const form = useForm<ResetPasswordInput>({
    resolver: schemaResolver(resetPasswordSchema),
    defaultValues: { token, password: "" },
    mode: "onTouched",
  });

  async function onSubmit(values: ResetPasswordInput) {
    setServerError(null);
    try {
      await api.post<{ ok: true }>("/auth/reset-password", values);
      toast.success("Password updated. Please log in.");
      router.replace("/login");
    } catch (err) {
      setServerError(
        err instanceof ApiError ? err.message : "Something went wrong."
      );
    }
  }

  if (!token) {
    return (
      <div
        role="alert"
        className="border-destructive/30 bg-destructive/5 text-destructive rounded-md border px-3 py-2 text-sm"
      >
        This link is missing the reset token. Request a new one from the
        forgot-password page.
      </div>
    );
  }

  return (
    <form
      onSubmit={form.handleSubmit(onSubmit)}
      className="space-y-5"
      noValidate
    >
      <input type="hidden" {...form.register("token")} />
      <Field
        label="New password"
        htmlFor="password"
        error={form.formState.errors.password?.message}
      >
        <Input
          id="password"
          type="password"
          autoComplete="new-password"
          placeholder="••••••••"
          className="h-11 rounded-xl"
          aria-describedby="password-strength"
          {...form.register("password")}
        />
        <div id="password-strength" className="pt-2">
          <PasswordStrength value={form.watch("password") ?? ""} />
        </div>
      </Field>
      {serverError ? (
        <div
          role="alert"
          className="border-destructive/30 bg-destructive/5 text-destructive rounded-md border px-3 py-2 text-sm"
        >
          {serverError}
        </div>
      ) : null}
      <Button
        type="submit"
        className="h-11 w-full rounded-xl"
        size="lg"
        disabled={form.formState.isSubmitting}
      >
        {form.formState.isSubmitting ? "Saving…" : "Save new password"}
      </Button>
    </form>
  );
}
