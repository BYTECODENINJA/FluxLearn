"use client";

import { schemaResolver } from "@/lib/form";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { registerSchema, type RegisterInput } from "@fluxlearn/validation/auth";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password_input";
import { Button } from "@/components/ui/button";
import { PasswordStrength } from "@/components/ui/password_strength";
import Link from "next/link";
import { api, ApiError } from "@/lib/api_client";

interface RegisterResponse {
  id: string;
  email: string;
  message: string;
}

// confirmPassword is form-only; the API never sees it.
const formSchema = registerSchema
  .extend({ confirmPassword: z.string() })
  .refine((v) => v.password === v.confirmPassword, {
    message: "Passwords don't match.",
    path: ["confirmPassword"],
  });
type FormValues = z.infer<typeof formSchema>;

export function RegisterForm() {
  const [submitted, setSubmitted] = useState<RegisterResponse | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const form = useForm<FormValues>({
    resolver: schemaResolver(formSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      email: "",
      password: "",
      confirmPassword: "",
    },
    mode: "onTouched",
  });

  async function onSubmit(values: FormValues) {
    setServerError(null);
    try {
      const payload: RegisterInput = {
        firstName: values.firstName,
        lastName: values.lastName,
        email: values.email,
        password: values.password,
      };
      const data = await api.post<RegisterResponse>("/auth/register", payload);
      setSubmitted(data);
      toast.success("Account created – check your inbox.");
    } catch (err) {
      if (err instanceof ApiError) setServerError(err.message);
      else setServerError("Something went wrong. Please try again.");
    }
  }

  if (submitted) {
    return (
      <div className="border-border bg-card space-y-4 rounded-lg border p-5">
        <h2 className="text-lg font-semibold">Welcome to fluxlearn.</h2>
        <p className="text-muted-foreground text-sm">{submitted.message}</p>
        {process.env.NODE_ENV === "production" ? (
          <p className="text-sm">
            We sent a verification link and a 6-digit code to{" "}
            <span className="text-foreground font-mono">{submitted.email}</span>
            . Password login stays closed until you use one of them.{" "}
            <Link
              href="/verify"
              className="text-foreground font-semibold underline underline-offset-4"
            >
              Enter the code
            </Link>
          </p>
        ) : (
          <p className="text-sm">
            Account created for{" "}
            <span className="text-foreground font-mono">{submitted.email}</span>
            .{" "}
            <Link
              href="/login"
              className="text-foreground font-semibold underline underline-offset-4"
            >
              Log in
            </Link>
          </p>
        )}
      </div>
    );
  }

  return (
    <form
      onSubmit={form.handleSubmit(onSubmit)}
      className="space-y-5"
      noValidate
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="First name"
          htmlFor="firstName"
          error={form.formState.errors.firstName?.message}
        >
          <Input
            id="firstName"
            autoComplete="given-name"
            placeholder="Noor"
            className="h-11 rounded-xl"
            {...form.register("firstName")}
          />
        </Field>
        <Field
          label="Last name"
          htmlFor="lastName"
          error={form.formState.errors.lastName?.message}
        >
          <Input
            id="lastName"
            autoComplete="family-name"
            placeholder="Mohammad"
            className="h-11 rounded-xl"
            {...form.register("lastName")}
          />
        </Field>
      </div>

      <Field
        label="Email"
        htmlFor="email"
        error={form.formState.errors.email?.message}
      >
        <Input
          id="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="fluxlearn@fluxlearn.com"
          className="h-11 rounded-xl"
          {...form.register("email")}
        />
      </Field>

      <Field
        label="Password"
        htmlFor="password"
        error={form.formState.errors.password?.message}
      >
        <PasswordInput
          id="password"
          autoComplete="new-password"
          placeholder="At least 8 characters"
          className="h-11 rounded-xl"
          aria-describedby="password-strength"
          {...form.register("password")}
        />
        <div id="password-strength" className="pt-2">
          <PasswordStrength value={form.watch("password") ?? ""} />
        </div>
      </Field>

      <Field
        label="Confirm password"
        htmlFor="confirmPassword"
        error={form.formState.errors.confirmPassword?.message}
      >
        <PasswordInput
          id="confirmPassword"
          autoComplete="new-password"
          placeholder="Repeat your password"
          className="h-11 rounded-xl"
          {...form.register("confirmPassword")}
        />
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
        {form.formState.isSubmitting ? "Creating account…" : "Create account"}
      </Button>
    </form>
  );
}
