"use client";

import { schemaResolver } from "@/lib/form";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import {
  verifyEmailCodeSchema,
  type VerifyEmailCodeInput,
} from "@fluxlearn/validation/auth";
import { api, ApiError } from "@/lib/api_client";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

type State = "idle" | "loading" | "ok" | "error";

export function VerifyContent() {
  const params = useSearchParams();
  const token = params.get("token");
  const [state, setState] = useState<State>(token ? "loading" : "idle");
  const [message, setMessage] = useState("");
  const [resending, setResending] = useState(false);

  const form = useForm<VerifyEmailCodeInput>({
    resolver: schemaResolver(verifyEmailCodeSchema),
    defaultValues: { email: "", code: "" },
    mode: "onTouched",
  });

  useEffect(() => {
    if (!token) return;
    void api
      .post<{ ok: true }>("/auth/verify-email", { token })
      .then(() => {
        setState("ok");
        setMessage("Your email is verified. You can log in now.");
      })
      .catch((err: unknown) => {
        setState("error");
        setMessage(
          err instanceof ApiError ? err.message : "Something went wrong."
        );
      });
  }, [token]);

  async function onSubmit(values: VerifyEmailCodeInput) {
    setState("loading");
    try {
      await api.post<{ ok: true }>("/auth/verify-email/code", values);
      setState("ok");
      setMessage("Your email is verified. You can log in now.");
    } catch (err) {
      setState("error");
      setMessage(
        err instanceof ApiError ? err.message : "Something went wrong."
      );
    }
  }

  // Signed-out resend (POST /auth/verify-email/resend with { email }). The API
  // answers the same whether or not the address has an account.
  async function onResend() {
    const ok = await form.trigger("email");
    if (!ok) return;
    setResending(true);
    try {
      await api.post<{ ok: true }>("/auth/verify-email/resend", {
        email: form.getValues("email"),
      });
      setState("error" === state ? "idle" : state);
      toast.success(
        "If that email has an unverified account, a new link and code are on the way."
      );
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Couldn't send a new code. Try again."
      );
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">
          Verify your email
        </h1>
        <p className="text-muted-foreground text-sm">
          Use the link from the email, or enter the 6-digit code.
        </p>
      </div>

      {state !== "idle" ? (
        <div
          role={state === "error" ? "alert" : undefined}
          className={
            state === "ok"
              ? "border-success/30 bg-success/5 text-success rounded-md border px-3 py-2 text-sm"
              : state === "error"
                ? "border-destructive/30 bg-destructive/5 text-destructive rounded-md border px-3 py-2 text-sm"
                : "border-border bg-muted text-muted-foreground rounded-md border px-3 py-2 text-sm"
          }
        >
          {state === "loading" ? "Verifying…" : message}
        </div>
      ) : null}

      {state === "ok" ? (
        <Button asChild size="lg" className="h-11 w-full">
          <Link href="/login">Go to log in</Link>
        </Button>
      ) : (
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="space-y-4"
          noValidate
        >
          <Field
            label="Email"
            htmlFor="verify-email"
            error={form.formState.errors.email?.message}
          >
            <Input
              id="verify-email"
              type="email"
              autoComplete="email"
              className="h-11"
              placeholder="you@school.edu"
              {...form.register("email")}
            />
          </Field>
          <Field
            label="Code"
            htmlFor="verify-code"
            error={form.formState.errors.code?.message}
          >
            <Input
              id="verify-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              className="h-11 tracking-[0.3em]"
              placeholder="000000"
              maxLength={6}
              {...form.register("code")}
            />
          </Field>
          <Button
            type="submit"
            size="lg"
            className="h-11 w-full"
            disabled={state === "loading"}
          >
            Verify code
          </Button>
          <p className="text-muted-foreground text-center text-sm">
            No email?{" "}
            <button
              type="button"
              onClick={onResend}
              disabled={resending}
              className="text-foreground font-medium underline-offset-4 hover:underline disabled:opacity-50"
            >
              {resending ? "Sending…" : "Send a new code"}
            </button>
          </p>
        </form>
      )}
    </div>
  );
}
