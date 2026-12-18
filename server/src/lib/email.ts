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

// Pulls the bare address out of "Name <addr@x>" or a plain "addr@x".
function fromAddress(from: string): string {
  const match = from.match(/<([^>]+)>/);
  return (match?.[1] ?? from).trim().toLowerCase();
}

/**
 * Runs once at startup (non-blocking). Logs whether outgoing email is actually
 * working, so a misconfiguration is visible immediately in the app/container
 * logs instead of silently dropping mail. Also warns about the common Gmail
 * trap of an EMAIL_FROM that doesn't match the authenticated account.
 */
export async function verifyEmailTransport(): Promise<void> {
  const t = getTransporter();
  if (!t) {
    logger.warn(
      {},
      "Email not configured (set SMTP_HOST, EMAIL_USER, EMAIL_PASS): verification and reset codes are written to the in-memory outbox, not sent",
    );
    return;
  }
  if (env.EMAIL_FROM && env.EMAIL_USER && fromAddress(env.EMAIL_FROM) !== env.EMAIL_USER.toLowerCase()) {
    logger.warn(
      {},
      "EMAIL_FROM address differs from EMAIL_USER; Gmail (and most providers) reject or rewrite mail unless it is sent from the authenticated address or a verified alias",
    );
  }
  try {
    await t.verify();
    logger.info({ host: env.SMTP_HOST, port: env.SMTP_PORT ?? 465 }, "SMTP verified; outgoing email is enabled");
  } catch (err) {
    const smtp = err as { name?: unknown; code?: unknown; responseCode?: unknown };
    logger.error(
      {
        error: typeof smtp.name === "string" ? smtp.name : "SMTPError",
        ...(typeof smtp.code === "string" ? { code: smtp.code } : {}),
        ...(typeof smtp.responseCode === "number" ? { responseCode: smtp.responseCode } : {}),
      },
      "SMTP verification failed; outgoing email will not work until this is fixed",
    );
  }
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
 * Sends an email. When SMTP is not configured (local dev, CI, tests), it stores
 * the message in the in-memory outbox; logs include metadata only, never codes.
 */
export async function sendMail(mail: Mail): Promise<void> {
  const t = getTransporter();
  if (!t) {
    outbox.push({ to: mail.to, subject: mail.subject, text: mail.text });
    if (!env.isProduction && !env.isTest) {
      logger.info({ subject: mail.subject }, "email captured in local outbox (SMTP not configured)");
    }
    return;
  }
  try {
    const result = await t.sendMail({
      from: env.EMAIL_FROM || env.EMAIL_USER,
      to: mail.to,
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
    });
    const accepted = result.accepted ?? [];
    const rejected = result.rejected ?? [];

    // Nodemailer can resolve successfully even when the SMTP server rejected
    // every recipient. Treat that as a delivery failure so callers don't
    // mistake a rejected message for a sent one.
    if (accepted.length === 0) {
      logger.error(
        { messageId: result.messageId, acceptedCount: 0, rejectedCount: rejected.length },
        "SMTP rejected all email recipients",
      );
      throw new Error("SMTP rejected all email recipients");
    }

    // Do not log addresses, message bodies, codes, or SMTP response text.
    logger.info(
      {
        messageId: result.messageId,
        acceptedCount: accepted.length,
        rejectedCount: rejected.length,
      },
      "SMTP accepted email for delivery",
    );
  } catch (err) {
    // SMTP errors may include addresses, server responses, or credentials.
    // Record only stable diagnostic fields and throw a sanitized error so the
    // global error handler cannot accidentally serialize the raw SMTP error.
    if (!(err instanceof Error && err.message === "SMTP rejected all email recipients")) {
      const smtp = err as { name?: unknown; code?: unknown; command?: unknown; responseCode?: unknown };
      logger.error(
        {
          error: typeof smtp.name === "string" ? smtp.name : "SMTPError",
          ...(typeof smtp.code === "string" ? { code: smtp.code } : {}),
          ...(typeof smtp.command === "string" ? { command: smtp.command } : {}),
          ...(typeof smtp.responseCode === "number" ? { responseCode: smtp.responseCode } : {}),
        },
        "SMTP email delivery failed",
      );
    }
    throw new Error("Email delivery failed");
  }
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
