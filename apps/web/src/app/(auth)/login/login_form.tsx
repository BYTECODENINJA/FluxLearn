"use client";

import { schemaResolver } from "@/lib/form";
import { useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import type { Route } from "next";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { loginSchema, type LoginInput } from "@fluxlearn/validation/auth";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password_input";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api_client";
import { useAuth } from "@/providers/auth_provider";
import type { AuthUser } from "@/lib/permissions";
import { safeNextPath } from "@/lib/safe_next";

type LoginResponse = AuthUser;

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  // Same-origin relative paths only; the query string is kept.
  const next = safeNextPath(params.get("next")) ?? "/app";
  const { setUser } = useAuth();
  const [isPending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);

  const form = useForm<LoginInput>({
    resolver: schemaResolver(loginSchema),
    defaultValues: { email: "", password: "" },
    mode: "onTouched",
  });

  async function onSubmit(values: LoginInput) {
    setServerError(null);
    try {
      const data = await api.post<LoginResponse>("/auth/login", values);
      // Skip the /auth/me round-trip entirely: the login response IS the user
      // shape, including role + permissions. This avoids the race / cookie
      // edge cases that caused post-login pages to bounce back to /login.
      setUser(data);
      toast.success(`Welcome back, ${data.firstName}.`);
      startTransition(() => {
        const target = (
          data.role === "super_admin"
            ? "/platform"
            : data.role === "user"
              ? "/welcome"
              : next
        ) as Route;
        router.replace(target);
      });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === "INACTIVE_ACCOUNT") {
          // The API names the reason (pending approval, suspended school, ...).
          setServerError(
            err.message ||
              "Your account is not active yet - wait for school approval, or contact support."
          );
        } else if (err.code === "EMAIL_NOT_VERIFIED") {
          setServerError(
            "Verify your email before logging in. Open the link we sent, or enter the 6-digit code on the verification page."
          );
        } else {
          setServerError(err.message);
        }
      } else {
        setServerError("Something went wrong. Please try again.");
      }
    }
  }

  return (
    <form
      onSubmit={form.handleSubmit(onSubmit)}
      className="space-y-5"
      noValidate
      aria-busy={isPending || form.formState.isSubmitting}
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
          placeholder="name@school.edu"
          className="h-11 rounded-xl"
          aria-invalid={Boolean(form.formState.errors.email)}
          {...form.register("email")}
        />
      </Field>

      <Field
        label="Password"
        htmlFor="password"
        error={form.formState.errors.password?.message}
        labelAction={
          <Link
            href="/forgot-password"
            className="text-muted-foreground hover:text-foreground text-xs underline-offset-4 hover:underline"
          >
            Forgot?
          </Link>
        }
      >
        <PasswordInput
          id="password"
          autoComplete="current-password"
          placeholder="Your password"
          className="h-11 rounded-xl"
          aria-invalid={Boolean(form.formState.errors.password)}
          {...form.register("password")}
        />
      </Field>

      {serverError ? (
        <div
          role="alert"
          className="border-destructive/30 bg-destructive/5 text-destructive rounded-md border px-3 py-2 text-sm"
        >
          {serverError}{" "}
          {serverError.startsWith("Verify your email") ? (
            <Link
              href="/verify"
              className="font-semibold underline underline-offset-4"
            >
              Enter the code
            </Link>
          ) : null}
        </div>
      ) : null}

      <Button
        type="submit"
        className="h-11 w-full rounded-xl"
        size="lg"
        disabled={form.formState.isSubmitting || isPending}
      >
        {form.formState.isSubmitting || isPending ? "Logging in…" : "Log in"}
      </Button>
    </form>
  );
}
