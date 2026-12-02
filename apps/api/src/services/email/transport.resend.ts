import { Resend } from "resend";
import { logger } from "../../utils/logger.js";
import type { EmailMessage, EmailTransport } from "./index.js";

export function resendTransport(apiKey: string, from: string): EmailTransport {
  const client = new Resend(apiKey);
  return {
    name: "resend",
    async send(msg: EmailMessage) {
      const { data, error } = await client.emails.send({
        from,
        to: Array.isArray(msg.to) ? msg.to : [msg.to],
        subject: msg.subject,
        html: msg.html,
        text: msg.text,
      });
      if (error) {
        // Resend's most common dev failure is "The domain is not verified" -
        // log the full error so the operator sees the actual reason instead
        // of a generic "Resend send failed". Two fixes: verify the EMAIL_FROM
        // domain in the Resend dashboard, or set EMAIL_FROM to
        // "fluxlearn <onboarding@resend.dev>" (Resend's sandbox sender, which
        // only delivers to your Resend account owner address).
        logger.error(
          { err: error, from, to: msg.to, subject: msg.subject },
          "[email/resend] send failed"
        );
        throw new Error(`Resend send failed: ${error.message}`);
      }
      return { id: data?.id ?? "unknown" };
    },
  };
}
