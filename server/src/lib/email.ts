import nodemailer, { type Transporter } from "nodemailer";
import { env } from "../config/env";
import { logger } from "./logger";

let transporter: Transporter | null = null;

function getTransporter(): Transporter | null {
  if (!env.emailConfigured) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT ?? 465,
      secure: (env.SMTP_PORT ?? 465) === 465, // SSL on 465, STARTTLS otherwise
      auth: { user: env.EMAIL_USER!, pass: env.EMAIL_PASS! },
    });
  }
  return transporter;
}

interface Mail {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

// When SMTP is not configured, sent messages are captured here instead. Used by
// local development and the test suite to read verification codes.
export const outbox: Array<{ to: string; subject: string; text: string }> = [];

/**
 * Sends an email. When SMTP is not configured (local dev, CI, tests), it logs
 * the message instead of sending, so flows keep working without a mail server.
 * Codes are never logged in production.
 */
export async function sendMail(mail: Mail): Promise<void> {
  const t = getTransporter();
  if (!t) {
    outbox.push({ to: mail.to, subject: mail.subject, text: mail.text });
    if (!env.isProduction && !env.isTest) {
      logger.info({ to: mail.to, subject: mail.subject, body: mail.text }, "email (not sent — SMTP not configured)");
    }
    return;
  }
  await t.sendMail({
    from: env.EMAIL_FROM ?? env.EMAIL_USER,
    to: mail.to,
    subject: mail.subject,
    text: mail.text,
    html: mail.html,
  });
}

export async function sendVerificationCode(email: string, code: string): Promise<void> {
  await sendMail({
    to: email,
    subject: "Your verification code",
    text: `Your Koonage Service Desk verification code is ${code}. It expires in ${env.CODE_TTL_MINUTES} minutes.`,
  });
}

export async function sendPasswordResetCode(email: string, code: string): Promise<void> {
  await sendMail({
    to: email,
    subject: "Reset your password",
    text: `Your Koonage Service Desk password reset code is ${code}. It expires in ${env.CODE_TTL_MINUTES} minutes. If you didn't request this, ignore this email.`,
  });
}
