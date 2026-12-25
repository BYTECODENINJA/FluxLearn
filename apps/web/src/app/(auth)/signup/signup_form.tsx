"use client";

import { schemaResolver } from "@/lib/form";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import {
  signupSchoolSchema,
  type SignupSchoolInput,
} from "@fluxlearn/validation/schools";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { PasswordInput } from "@/components/ui/password_input";
import { Button } from "@/components/ui/button";
import { PasswordStrength } from "@/components/ui/password_strength";
import { api, ApiError } from "@/lib/api_client";

type SignupResponse = {
  school: { id: string; name: string; status: string };
  admin: { id: string; email: string };
  message: string;
};

// confirmPassword is form-only; we strip it before sending to the API.
const formSchema = signupSchoolSchema
  .extend({
    admin: signupSchoolSchema.shape.admin.extend({
      confirmPassword: z.string(),
    }),
  })
  .refine((v) => v.admin.password === v.admin.confirmPassword, {
    message: "Passwords don't match.",
    path: ["admin", "confirmPassword"],
  });
type FormValues = z.infer<typeof formSchema>;

const INSTITUTION_OPTIONS = [
  { value: "school", label: "School (K-12)" },
  { value: "college", label: "College / University" },
  { value: "institute", label: "Institute" },
  { value: "coaching", label: "Coaching center" },
] as const;

export function SignupForm() {
  const [submitted, setSubmitted] = useState<SignupResponse | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const form = useForm<FormValues>({
    resolver: schemaResolver(formSchema),
    defaultValues: {
      institutionName: "",
      institutionType: "school",
      address: "",
      contactEmail: "",
      contactPhone: "",
      expectedStudentCount: 0,
      admin: {
        firstName: "",
        lastName: "",
        email: "",
        password: "",
        confirmPassword: "",
      },
    },
    mode: "onTouched",
  });

  async function onSubmit(values: FormValues) {
    setServerError(null);
    try {
      const payload: SignupSchoolInput = {
        institutionName: values.institutionName,
        institutionType: values.institutionType,
        address: values.address,
        contactEmail: values.contactEmail,
        contactPhone: values.contactPhone,
        expectedStudentCount: values.expectedStudentCount,
        admin: {
          firstName: values.admin.firstName,
          lastName: values.admin.lastName,
          email: values.admin.email,
          password: values.admin.password,
        },
      };
      const data = await api.post<SignupResponse>("/schools/signup", payload);
      setSubmitted(data);
      toast.success("Application received.");
    } catch (err) {
      if (err instanceof ApiError) {
        // The "school admin email" field has to be a brand-new account because
        // /schools/signup creates the User row. If the email already exists,
        // route the user to /login (then they can use /onboarding/school to
        // bring a school onto their existing account).
        if (err.code === "CONFLICT" || err.status === 409) {
          setServerError(
            "An account with this admin email already exists. Log in with that account and use the in-app school setup, or enter a different admin email."
          );
        } else {
          setServerError(err.message);
        }
      } else setServerError("Something went wrong. Please try again.");
    }
  }

  if (submitted) {
    return (
      <div className="border-border bg-card space-y-4 rounded-lg border p-5">
        <h2 className="text-lg font-semibold">
          Thanks – your application is in.
        </h2>
        <p className="text-muted-foreground text-sm">{submitted.message}</p>
        <p className="text-sm">
          We&apos;ve sent a verification email to{" "}
          <span className="text-foreground font-mono">
            {submitted.admin.email}
          </span>
          . Confirm it while we review your application.
        </p>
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
        label="Institution name"
        htmlFor="institutionName"
        error={form.formState.errors.institutionName?.message}
      >
        <Input
          id="institutionName"
          autoComplete="organization"
          placeholder="North Ridge School"
          className="h-11 rounded-xl"
          {...form.register("institutionName")}
        />
      </Field>

      <Field
        label="Institution type"
        htmlFor="institutionType"
        error={form.formState.errors.institutionType?.message}
      >
        <Select id="institutionType" {...form.register("institutionType")}>
          {INSTITUTION_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      </Field>

      <Field
        label="Address"
        htmlFor="address"
        error={form.formState.errors.address?.message}
      >
        <Input
          id="address"
          autoComplete="street-address"
          placeholder="12 Lake Road, Springfield"
          className="h-11 rounded-xl"
          {...form.register("address")}
        />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Contact email"
          htmlFor="contactEmail"
          error={form.formState.errors.contactEmail?.message}
        >
          <Input
            id="contactEmail"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="fluxlearn@fluxlearn.com"
            className="h-11 rounded-xl"
            {...form.register("contactEmail")}
          />
        </Field>
        <Field
          label="Contact phone"
          htmlFor="contactPhone"
          error={form.formState.errors.contactPhone?.message}
        >
          <Input
            id="contactPhone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="+1 555 0100"
            className="h-11 rounded-xl"
            {...form.register("contactPhone")}
          />
        </Field>
      </div>

      <Field
        label="Expected student count"
        htmlFor="expectedStudentCount"
        error={form.formState.errors.expectedStudentCount?.message}
        hint="Approximate – we use this for capacity planning only."
      >
        <Input
          id="expectedStudentCount"
          type="number"
          inputMode="numeric"
          min={0}
          placeholder="240"
          className="h-11 rounded-xl"
          {...form.register("expectedStudentCount", { valueAsNumber: true })}
        />
      </Field>

      <fieldset className="border-border space-y-4 rounded-lg border p-4">
        <legend className="text-foreground px-2 text-sm font-medium">
          School admin
        </legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="First name"
            htmlFor="admin.firstName"
            error={form.formState.errors.admin?.firstName?.message}
          >
            <Input
              id="admin.firstName"
              autoComplete="given-name"
              placeholder="Noor"
              className="h-11 rounded-xl"
              {...form.register("admin.firstName")}
            />
          </Field>
          <Field
            label="Last name"
            htmlFor="admin.lastName"
            error={form.formState.errors.admin?.lastName?.message}
          >
            <Input
              id="admin.lastName"
              autoComplete="family-name"
              placeholder="Mohammad"
              className="h-11 rounded-xl"
              {...form.register("admin.lastName")}
            />
          </Field>
        </div>
        <Field
          label="Email"
          htmlFor="admin.email"
          error={form.formState.errors.admin?.email?.message}
        >
          <Input
            id="admin.email"
            type="email"
            autoComplete="email"
            placeholder="fluxlearn@fluxlearn.com"
            className="h-11 rounded-xl"
            {...form.register("admin.email")}
          />
        </Field>
        <Field
          label="Password"
          htmlFor="admin.password"
          error={form.formState.errors.admin?.password?.message}
        >
          <PasswordInput
            id="admin.password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            className="h-11 rounded-xl"
            aria-describedby="admin.password-strength"
            {...form.register("admin.password")}
          />
          <div id="admin.password-strength" className="pt-2">
            <PasswordStrength value={form.watch("admin.password") ?? ""} />
          </div>
        </Field>
        <Field
          label="Confirm password"
          htmlFor="admin.confirmPassword"
          error={form.formState.errors.admin?.confirmPassword?.message}
        >
          <PasswordInput
            id="admin.confirmPassword"
            autoComplete="new-password"
            placeholder="Repeat your password"
            className="h-11 rounded-xl"
            {...form.register("admin.confirmPassword")}
          />
        </Field>
      </fieldset>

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
        {form.formState.isSubmitting ? "Submitting…" : "Submit application"}
      </Button>
    </form>
  );
}
