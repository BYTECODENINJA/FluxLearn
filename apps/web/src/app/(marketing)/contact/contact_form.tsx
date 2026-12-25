"use client";

import { schemaResolver } from "@/lib/form";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import Link from "next/link";

const CONTACT_EMAIL = "hello@https://fluxlearn.com";

const contactSchema = z.object({
  firstName: z.string().trim().min(1, "Enter your first name."),
  lastName: z.string().trim().min(1, "Enter your last name."),
  email: z.string().trim().email("Enter a valid email."),
  phone: z.string().trim(),
  message: z.string().trim().min(10, "Write at least a short note."),
  privacy: z.literal(true, {
    error: "Agree to the privacy policy to send this.",
  }),
});

type ContactInput = z.infer<typeof contactSchema>;

export function ContactForm() {
  const form = useForm<ContactInput>({
    resolver: schemaResolver(contactSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      email: "",
      phone: "",
      message: "",
      privacy: undefined,
    },
    mode: "onTouched",
  });

  function onSubmit(values: ContactInput) {
    const subject = `fluxlearn - message from ${values.firstName} ${values.lastName}`;
    const lines = [
      values.message,
      "",
      `${values.firstName} ${values.lastName}`,
      values.email,
      values.phone ? values.phone : "",
    ].filter((line) => line !== "");
    const href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join("\n"))}`;
    window.location.assign(href);
    toast.success("Opening your email app with this message.");
    form.reset();
  }

  return (
    <form
      onSubmit={form.handleSubmit(onSubmit)}
      className="bg-card space-y-5 rounded-2xl p-6 shadow-sm sm:p-8"
      noValidate
      aria-busy={form.formState.isSubmitting}
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          label="First name"
          htmlFor="firstName"
          error={form.formState.errors.firstName?.message}
        >
          <Input
            id="firstName"
            autoComplete="given-name"
            className="h-11 rounded-lg"
            aria-invalid={Boolean(form.formState.errors.firstName)}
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
            className="h-11 rounded-lg"
            aria-invalid={Boolean(form.formState.errors.lastName)}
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
          autoComplete="email"
          placeholder="you@school.edu"
          className="h-11 rounded-lg"
          aria-invalid={Boolean(form.formState.errors.email)}
          {...form.register("email")}
        />
      </Field>
      <Field
        label="Phone"
        htmlFor="phone"
        hint="Optional. Include a country code if you add one."
        error={form.formState.errors.phone?.message}
      >
        <Input
          id="phone"
          type="tel"
          autoComplete="tel"
          className="h-11 rounded-lg"
          {...form.register("phone")}
        />
      </Field>
      <Field
        label="Message"
        htmlFor="message"
        error={form.formState.errors.message?.message}
      >
        <Textarea
          id="message"
          rows={5}
          className="min-h-32 rounded-lg shadow-sm"
          aria-invalid={Boolean(form.formState.errors.message)}
          {...form.register("message")}
        />
      </Field>
      <div className="space-y-1.5">
        <label className="flex items-start gap-3 text-sm leading-relaxed">
          <Checkbox className="mt-0.5" {...form.register("privacy")} />
          <span>
            I agree to the{" "}
            <Link
              href="/legal/privacy"
              className="text-primary font-semibold hover:underline"
            >
              privacy policy
            </Link>
            .
          </span>
        </label>
        {form.formState.errors.privacy ? (
          <p className="text-destructive text-sm">
            {form.formState.errors.privacy.message}
          </p>
        ) : null}
      </div>
      <Button
        type="submit"
        size="lg"
        className="h-11 w-full rounded-lg"
        disabled={form.formState.isSubmitting}
      >
        Send message
      </Button>
    </form>
  );
}
