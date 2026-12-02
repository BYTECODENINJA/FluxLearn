import { z } from "zod";
import { email, strongPassword } from "./common.js";

export const loginSchema = z
  .object({
    email,
    password: z.string().min(1).max(128),
  })
  .strict();
export type LoginInput = z.infer<typeof loginSchema>;

export const forgotPasswordSchema = z.object({ email }).strict();
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
  .object({
    token: z.string().min(1),
    password: strongPassword,
  })
  .strict();
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export const verifyEmailSchema = z
  .object({ token: z.string().min(1) })
  .strict();
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;

// Signed-out callers name the inbox; signed-in callers may send no body.
export const resendVerificationSchema = z
  .object({ email: email.optional() })
  .strict()
  .optional()
  .transform((value) => value ?? {});
export type ResendVerificationInput = z.infer<typeof resendVerificationSchema>;

export const verifyEmailCodeSchema = z
  .object({
    email,
    code: z
      .string()
      .regex(/^\d{6}$/u, "Enter the 6-digit code from the email."),
  })
  .strict();
export type VerifyEmailCodeInput = z.infer<typeof verifyEmailCodeSchema>;

// public self-registration. Creates an unaffiliated `user` account.
// confirmPassword is enforced client-side only (see register-form.tsx).
export const registerSchema = z
  .object({
    firstName: z.string().trim().min(1).max(80),
    lastName: z.string().trim().min(1).max(80),
    email,
    password: strongPassword,
  })
  .strict();
export type RegisterInput = z.infer<typeof registerSchema>;

// Google sign-in. The browser obtains an ID token via
// signInWithPopup(GoogleAuthProvider) and posts it here. The API verifies it
// against the Firebase project, then issues the same fluxlearn_access /
// fluxlearn_refresh cookies a password login would.
export const googleSignInSchema = z
  .object({
    idToken: z.string().min(1).max(8000),
  })
  .strict();
export type GoogleSignInInput = z.infer<typeof googleSignInSchema>;
