// Lifetimes of the single-use links fluxlearn emails, in minutes, read
// from the configured env vars. The code that issues a token and the email
// that says when it expires both read them here, so the two can't drift.

import { loadServerEnv } from "@fluxlearn/config/server";

export function passwordResetTtlMinutes(): number {
  return loadServerEnv().PASSWORD_RESET_TTL_MIN;
}

/**
 * A new account's first "set your password" link. It is a password-reset
 * token, but the person didn't ask for it and may not open it right away, so
 * it lasts 24 times as long as a reset link (24 hours by default).
 */
export function accountInviteTtlMinutes(): number {
  return passwordResetTtlMinutes() * 24;
}

export function emailVerificationTtlMinutes(): number {
  return loadServerEnv().EMAIL_VERIFICATION_TTL_HOURS * 60;
}

export function adminTransferTtlMinutes(): number {
  return loadServerEnv().ADMIN_TRANSFER_TTL_HOURS * 60;
}

export function expiresIn(minutes: number, now = Date.now()): Date {
  return new Date(now + minutes * 60_000);
}

/** 60 -> "1 hour", 1440 -> "24 hours", 30 -> "30 minutes", 90 -> "90 minutes". */
export function formatDuration(minutes: number): string {
  if (minutes >= 60 && minutes % 60 === 0) {
    const hours = minutes / 60;
    return `${hours} ${hours === 1 ? "hour" : "hours"}`;
  }
  return `${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
}
