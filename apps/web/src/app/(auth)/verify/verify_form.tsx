"use client";

import { useEffect, useRef, useState, type ReactElement } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import {
  verifyEmailCodeSchema,
  type VerifyEmailCodeInput,
} from "@fluxlearn/validation/auth";
import { schemaResolver } from "@/lib/form";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api_client";

type Status = "idle" | "working" | "done" | "error";

function VerifySuccess(): ReactElement {
  return (
    <div
      role="status"
      className="border-border bg-card rounded-md border p-5 text-sm"
    >
      <p className="text-foreground font-medium">Email verified</p>
      <p className="text-muted-foreground mt-1">
        Your address is confirmed. You can now{" "}
        <Link
          href="/login"
          className="text-foreground underline underline-offset-4"
        >
          log in
        </Link>
        .
      </p>
    </div>
  );
}

export function VerifyEmailForm(): ReactElement {
  const params = useSearchParams();
  const token = params.get("token");
  const [status, setStatus] = useState<Status>(token ? "working" : "idle");
  const [message, setMessage] = useState<string | null>(null);
  const submittedToken = useRef(false);

  const form = useForm<VerifyEmailCodeInput>({
    resolver: schemaResolver(verifyEmailCodeSchema),
    defaultValues: { email: "", code: "" },
    mode: "onTouched",
  });

  useEffect(() => {
    if (!token || submittedToken.current) return;
    submittedToken.current = true;
    void (async () => {
      try {
        await api.post<{ ok: true }>("/auth/verify-email", { token });
        setStatus("done");
      } catch (err) {
        setStatus("error");
        setMessage(
          err instanceof ApiError
            ? err.message
            : "That verification link is invalid or has expired."
        );
      }
    })();
  }, [token]);

  async function onSubmit(values: VerifyEmailCodeInput): Promise<void> {
    setStatus("working");
    setMessage(null);
    try {
      await api.post<{ ok: true }>("/auth/verify-email/code", values);
      setStatus("done");
    } catch (err) {
      setStatus("error");
      setMessage(
        err instanceof ApiError ? err.message : "We couldn't verify that code."
      );
    }
  }

  async function resend(): Promise<void> {
    const email = form.getValues("email").trim();
    if (!email) {
      form.setError("email", { message: "Enter your email first." });
      return;
    }
    try {
      await api.post("/auth/verify-email/resend", { email });
      toast.success(
        "If that address needs verifying, a new code is on its way."
      );
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Couldn't resend the code."
      );
    }
  }

  if (status === "done") return <VerifySuccess />;

  if (token && status === "working") {
    return (
      <p role="status" className="text-muted-foreground text-sm">
        Verifying your email…
      </p>
    );
  }

  return (
    <div className="space-y-5">
      {message ? (
        <div
          role="alert"
          className="border-destructive/30 bg-destructive/5 text-destructive rounded-md border px-3 py-2 text-sm"
        >
          {message}
        </div>
      ) : null}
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
        <Field
          label="Code"
          htmlFor="code"
          hint="Enter the 6-digit code from the email we sent you."
          error={form.formState.errors.code?.message}
        >
          <Input
            id="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={6}
            placeholder="000000"
            className="h-11 rounded-xl font-mono tracking-[0.4em]"
            {...form.register("code")}
          />
        </Field>
        <Button
          type="submit"
          className="h-11 w-full rounded-xl"
          size="lg"
          disabled={form.formState.isSubmitting || status === "working"}
        >
          {form.formState.isSubmitting || status === "working"
            ? "Verifying…"
            : "Verify email"}
        </Button>
      </form>
      <div className="flex items-center justify-between text-sm">
        <button
          type="button"
          onClick={() => void resend()}
          className="text-muted-foreground hover:text-foreground underline-offset-4 hover:underline"
        >
          Resend code
        </button>
        <Link
          href="/login"
          className="text-muted-foreground hover:text-foreground underline-offset-4 hover:underline"
        >
          ← Back to log in
        </Link>
      </div>
    </div>
  );
}
