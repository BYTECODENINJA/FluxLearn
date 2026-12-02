// Best-effort delivery for emails that follow a change already saved (a new
// account, a password-reset request, a school approval, …). A provider outage
// must not turn that saved change into a 500: the caller would retry and hit
// "already exists", or - for forgot-password - learn that the address has an
// account. The failure is logged and the flow carries on.
//
// Kept apart from ./index.ts so tests that mock `sendEmail` also cover this.

import { logger } from "../../utils/logger.js";
import { sendEmail, type EmailMessage } from "./index.js";

/** Sends `msg`; returns false (after logging) instead of throwing. */
export async function trySendEmail(
  msg: EmailMessage,
  label: string,
  context: Record<string, unknown> = {}
): Promise<boolean> {
  try {
    await sendEmail(msg);
    return true;
  } catch (err) {
    logger.warn(
      { ...context, err: err instanceof Error ? err.message : String(err) },
      `${label}: email not delivered`
    );
    return false;
  }
}
