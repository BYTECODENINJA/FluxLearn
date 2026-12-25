// Plain-text + simple HTML email templates. Phase 5 can upgrade to React
// Email; Phase 1 keeps it simple and provider-portable.

import { loadServerEnv } from "@fluxlearn/config/server";
import {
  accountInviteTtlMinutes,
  adminTransferTtlMinutes,
  emailVerificationTtlMinutes,
  formatDuration,
  passwordResetTtlMinutes,
} from "../../utils/token_ttl.js";

function appUrl(): string {
  const env = loadServerEnv();
  return env.APP_URL;
}

function layout(title: string, body: string): string {
  return `<!doctype html><html><body style="font-family: -apple-system, system-ui, sans-serif; max-width: 560px; margin: 0 auto; padding: 32px; color: #111;">
  <div style="border: 1px solid #e5e5e5; border-radius: 12px; padding: 32px; background: #fff;">
    <div style="font-weight:700; font-size: 18px; margin-bottom: 24px; color: #3457D5;">fluxlearn</div>
    <h1 style="font-size:20px; margin: 0 0 16px;">${escape(title)}</h1>
    <div style="font-size:14px; line-height:1.6; color:#333;">${body}</div>
    <hr style="border:none; border-top: 1px solid #eee; margin: 24px 0;">
    <div style="font-size:12px; color:#888;">© ${new Date().getFullYear()} fluxlearn · <a href="${appUrl()}" style="color:#3457D5">://fluxlearn.com</a></div>
  </div>
</body></html>`;
}

function escape(s: string): string {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function actionButton(label: string, href: string): string {
  return `<p style="margin: 24px 0"><a href="${href}" style="background:#3457D5; color:#fff; padding: 10px 18px; border-radius:8px; text-decoration:none; font-weight: 600; display:inline-block;">${escape(label)}</a></p><p style="font-size:12px; color:#666;">Or paste this link:<br><span style="word-break: break-all;">${href}</span></p>`;
}

export function verifyEmailTemplate(name: string, link: string, code?: string) {
  const title = "Verify your email";
  const ttl = formatDuration(emailVerificationTtlMinutes());
  const codeBlock = code
    ? `<p>Or enter this code on the verification page:</p><p style="font-size:28px; letter-spacing:6px; font-weight:700;">${escape(code)}</p>`
    : "";
  const html = layout(
    title,
    `<p>Hi ${escape(name)},</p><p>Confirm this email address for your fluxlearn account.</p>${codeBlock}${actionButton("Verify email", link)}<p style="font-size:12px; color:#666;">This expires in ${ttl}.</p>`
  );
  const text = code
    ? `Hi ${name},\n\nYour verification code is ${code}.\n\nOr open: ${link}\n\nThis expires in ${ttl}.\n\n— fluxlearn`
    : `Hi ${name},\n\nVerify your email: ${link}\n\nThis expires in ${ttl}.\n\n— fluxlearn`;
  return { subject: "Verify your fluxlearn email", html, text };
}

export function passwordResetTemplate(name: string, link: string) {
  const ttl = formatDuration(passwordResetTtlMinutes());
  const html = layout(
    "Reset your password",
    `<p>Hi ${escape(name)},</p><p>We received a request to reset your fluxlearn password. Click below to choose a new one.</p>${actionButton("Reset password", link)}<p style="font-size:12px; color:#666;">If you didn't request this, you can safely ignore the email. The link expires in ${ttl}.</p>`
  );
  const text = `Hi ${name},\n\nReset your password: ${link}\n\nThis link expires in ${ttl}.\n\n— fluxlearn`;
  return { subject: "Reset your fluxlearn password", html, text };
}

/**
 * A new sign-in made for someone by an admin (teacher, staff member, parent,
 * school owner, platform admin). The link opens the set-password page and
 * lasts as long as the invite token (accountInviteTtlMinutes).
 */
export function accountInviteTemplate(input: {
  name: string;
  email: string;
  /** "a teacher", "a parent", … — how they were added. */
  roleLabel: string;
  /** The school that added them; null for a platform account. */
  schoolName: string | null;
  link: string;
}) {
  const ttl = formatDuration(accountInviteTtlMinutes());
  const where = input.schoolName
    ? `${input.schoolName} on fluxlearn`
    : "fluxlearn";
  const loginUrl = `${appUrl()}/login`;
  const html = layout(
    "Set your fluxlearn password",
    `<p>Hi ${escape(input.name)},</p><p>You've been added to <strong>${escape(where)}</strong> as ${escape(input.roleLabel)}. Your sign-in email is <strong>${escape(input.email)}</strong>. Choose a password to finish setting up your account.</p>${actionButton("Set password", input.link)}<p style="font-size:12px; color:#666;">This link expires in ${ttl} and works once. If it runs out, use "Forgot password" on the <a href="${loginUrl}" style="color:#3457D5">sign-in page</a> to get a new one.</p>`
  );
  const text = `Hi ${input.name},\n\nYou've been added to ${where} as ${input.roleLabel}. Your sign-in email is ${input.email}.\n\nSet your password: ${input.link}\n\nThis link expires in ${ttl} and works once. If it runs out, use "Forgot password" on ${loginUrl} to get a new one.\n\n— fluxlearn`;
  const subject = input.schoolName
    ? `Set your fluxlearn password for ${input.schoolName}`
    : "Set your fluxlearn password";
  return { subject, html, text };
}

export function schoolPendingTemplate(adminName: string, schoolName: string) {
  const html = layout(
    "Application received",
    `<p>Hi ${escape(adminName)},</p><p>We've received the application for <strong>${escape(schoolName)}</strong>. A fluxlearn super admin will review it shortly. You'll get another email once it's approved (or if we need more information).</p>`
  );
  const text = `Hi ${adminName},\n\nWe've received the application for ${schoolName}. You'll get another email once it's approved.\n\n— fluxlearn`;
  return {
    subject: "Your fluxlearn application is being reviewed",
    html,
    text,
  };
}

export function schoolApprovedTemplate(
  adminName: string,
  schoolName: string,
  loginUrl: string
) {
  const html = layout(
    "Your school is live on fluxlearn",
    `<p>Hi ${escape(adminName)},</p><p><strong>${escape(schoolName)}</strong> has been approved. You can log in and start setting things up.</p>${actionButton("Log in to fluxlearn", loginUrl)}`
  );
  const text = `Hi ${adminName},\n\n${schoolName} has been approved. Log in: ${loginUrl}\n\n— fluxlearn`;
  return { subject: `${schoolName} is approved on fluxlearn`, html, text };
}

export function schoolRejectedTemplate(
  adminName: string,
  schoolName: string,
  reason: string
) {
  const html = layout(
    "Application update",
    `<p>Hi ${escape(adminName)},</p><p>Unfortunately we weren't able to approve <strong>${escape(schoolName)}</strong> at this time.</p><p style="background:#fef3f2; border:1px solid #fed7d3; padding:12px; border-radius:8px;"><strong>Reason:</strong> ${escape(reason)}</p><p>If you believe this is a mistake, reply to this email and we'll take another look.</p>`
  );
  const text = `Hi ${adminName},\n\nUnfortunately we weren't able to approve ${schoolName} at this time.\n\nReason: ${reason}\n\n— fluxlearn`;
  return {
    subject: `Update on your fluxlearn application — ${schoolName}`,
    html,
    text,
  };
}

export function adminTransferTemplate(
  targetName: string,
  fromName: string,
  schoolName: string,
  link: string
) {
  const ttl = formatDuration(adminTransferTtlMinutes());
  const html = layout(
    "You've been nominated as a fluxlearn admin",
    `<p>Hi ${escape(targetName)},</p><p>${escape(fromName)} has nominated you as the new admin for <strong>${escape(schoolName)}</strong> on fluxlearn. Accept the role below — this link expires in ${ttl}.</p>${actionButton("Accept admin role", link)}`
  );
  const text = `Hi ${targetName},\n\n${fromName} has nominated you as the new admin for ${schoolName}. Accept here: ${link}\n\nThis link expires in ${ttl}.\n\n— fluxlearn`;
  return {
    subject: `Accept the fluxlearn admin role for ${schoolName}`,
    html,
    text,
  };
}

export function announcementTemplate(
  name: string,
  schoolName: string,
  title: string,
  body: string,
  link: string
) {
  const paragraphs = body
    .split(/\r?\n\r?\n+/u)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${escape(p).replaceAll(/\r?\n/gu, "<br>")}</p>`)
    .join("");

  const html = layout(
    title,
    `<p>Hi ${escape(name)},</p><p style="font-size:12px; color:#666;">Announcement from <strong>${escape(schoolName)}</strong></p>${paragraphs}${actionButton("View announcement", link)}`
  );
  const text = `Hi ${name},\n\nAnnouncement from ${schoolName}:\n\n${title}\n\n${body}\n\nView announcement: ${link}\n\n— fluxlearn`;
  return { subject: `${schoolName}: ${title}`, html, text };
}
