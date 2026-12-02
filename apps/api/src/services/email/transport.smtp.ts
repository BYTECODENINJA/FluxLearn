import nodemailer from "nodemailer";
import type { EmailMessage, EmailTransport } from "./index.js";

interface SmtpConfig {
  host: string;
  port: number;
  user: string;
  pass: string;
  secure: boolean;
  from: string;
}

export function smtpTransport(cfg: SmtpConfig): EmailTransport {
  const transporter = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: cfg.user ? { user: cfg.user, pass: cfg.pass } : undefined,
  });
  return {
    name: "smtp",
    async send(msg: EmailMessage) {
      const info = await transporter.sendMail({
        from: cfg.from,
        to: Array.isArray(msg.to) ? msg.to.join(", ") : msg.to,
        subject: msg.subject,
        html: msg.html,
        text: msg.text,
      });
      return { id: info.messageId };
    },
  };
}
