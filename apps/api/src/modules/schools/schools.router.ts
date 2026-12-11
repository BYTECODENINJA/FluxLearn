import { Router } from "express";
import { validate } from "../../middleware/validate.js";
import { requireAuth } from "../../middleware/auth.js";
import {
  signupSchoolSchema,
  quickSignupSchoolSchema,
} from "@fluxlearn/validation/schools";
import * as controller from "./schools.controler.js";

export const schoolsRouter: Router = Router();

// Public - no auth: anyone can submit a school application.
schoolsRouter.post(
  "/signup",
  validate({ body: signupSchoolSchema }),
  controller.signup
);

// Auth-required - for users who already have a session (e.g. just signed in
// with Google) and want to register a school in one step..
schoolsRouter.post(
  "/quick-signup",
  requireAuth,
  validate({ body: quickSignupSchoolSchema }),
  controller.quickSignup
);

// Auth-required - returns the school the calling user owns (any status), or
// null if they have not applied. Used by /welcome to surface application
// status. Available to any authenticated role; the API only ever returns the
// caller's own school.
schoolsRouter.get("/mine", requireAuth, controller.mine);
