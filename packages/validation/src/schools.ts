import { z } from "zod";
import { INSTITUTION_TYPES } from "@fluxlearn/types/roles";
import { email, phone, strongPassword } from "./common.js";

export const signupSchoolSchema = z
  .object({
    institutionName: z.string().trim().min(2).max(120),
    institutionType: z.enum(INSTITUTION_TYPES),
    address: z.string().trim().min(2).max(240),
    contactEmail: email,
    contactPhone: phone,
    expectedStudentCount: z.coerce.number().int().nonnegative().max(1_000_000),
    admin: z
      .object({
        firstName: z.string().trim().min(1).max(80),
        lastName: z.string().trim().min(1).max(80),
        email,
        password: strongPassword,
      })
      .strict(),
  })
  .strict();

export type SignupSchoolInput = z.infer<typeof signupSchoolSchema>;

// quick school onboarding for an already-authenticated user
// (typically post-Google-sign-in). Same school fields as signupSchoolSchema,
// minus the admin block - the calling user IS the admin.
export const quickSignupSchoolSchema = z
  .object({
    institutionName: z.string().trim().min(2).max(120),
    institutionType: z.enum(INSTITUTION_TYPES),
    address: z.string().trim().min(2).max(240),
    contactEmail: email,
    contactPhone: phone,
    expectedStudentCount: z.coerce.number().int().nonnegative().max(1_000_000),
  })
  .strict();

export type QuickSignupSchoolInput = z.infer<typeof quickSignupSchoolSchema>;

// School profile, edited by the school admin from Settings. Every field is
// optional (PATCH); status / ownership never change here.
export const updateSchoolProfileSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    type: z.enum(INSTITUTION_TYPES).optional(),
    address: z.string().trim().min(2).max(240).optional(),
    contactEmail: email.optional(),
    contactPhone: phone.optional(),
    expectedStudentCount: z.coerce
      .number()
      .int()
      .nonnegative()
      .max(1_000_000)
      .optional(),
    // BCP 47 tag such as "en-US"; ISO 4217 code such as "USD".
    locale: z
      .string()
      .trim()
      .regex(/^[a-z]{2,3}(-[A-Z]{2})?$/u, "Use a locale like en-US.")
      .optional(),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/u, "Use a 3-letter currency code like USD.")
      .optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: "Nothing to update." });

export type UpdateSchoolProfileInput = z.infer<
  typeof updateSchoolProfileSchema
>;
