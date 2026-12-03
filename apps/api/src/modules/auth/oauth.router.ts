import { Router } from "express";
import { validate } from "../../middleware/validate.js";
import {
  optionalAuth,
  requireAuth,
  requireAuthForSignOut,
} from "../../middleware/auth.js";
import { authRateLimit } from "../../middleware/rate_limit.js";
import {
  loginSchema,
  registerSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  verifyEmailSchema,
  verifyEmailCodeSchema,
  googleSignInSchema,
  resendVerificationSchema,
} from "@fluxlearn/validation/auth";
import * as controller from "./auth.controller.js";

export const authRouter: Router = Router();

authRouter.post(
  "/login",
  authRateLimit,
  validate({ body: loginSchema }),
  controller.login
);
authRouter.post(
  "/register",
  authRateLimit,
  validate({ body: registerSchema }),
  controller.register
);
authRouter.post(
  "/google",
  authRateLimit,
  validate({ body: googleSignInSchema }),
  controller.googleSignIn
);
authRouter.post("/logout", requireAuthForSignOut, controller.logout);
authRouter.post("/refresh", authRateLimit, controller.refresh);

authRouter.get("/me", requireAuth, controller.me);
authRouter.get("/csrf", controller.csrf);

authRouter.post(
  "/forgot-password",
  authRateLimit,
  validate({ body: forgotPasswordSchema }),
  controller.forgotPassword
);
authRouter.post(
  "/reset-password",
  authRateLimit,
  validate({ body: resetPasswordSchema }),
  controller.resetPassword
);
authRouter.post(
  "/verify-email",
  authRateLimit,
  validate({ body: verifyEmailSchema }),
  controller.verifyEmail
);
authRouter.post(
  "/verify-email/code",
  authRateLimit,
  validate({ body: verifyEmailCodeSchema }),
  controller.verifyEmailCode
);
authRouter.get("/oauth/:provider", authRateLimit, controller.oauthStart);
authRouter.get(
  "/oauth/:provider/callback",
  authRateLimit,
  controller.oauthCallback
);
// Signed in: resends to the session's account. Signed out (password login
// answers EMAIL_NOT_VERIFIED, so there is no session yet): pass { email }. The
// reply is the same whether or not that email has an account.
authRouter.post(
  "/verify-email/resend",
  authRateLimit,
  optionalAuth,
  validate({ body: resendVerificationSchema }),
  controller.resendVerification
);
