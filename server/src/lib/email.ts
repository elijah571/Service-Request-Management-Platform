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

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]!);
}

function codeEmailHtml({
  heading,
  intro,
  code,
  expiry,
  securityNote,
}: {
  heading: string;
  intro: string;
  code: string;
  expiry: string;
  securityNote: string;
}): string {
  const safeCode = escapeHtml(code);
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="color-scheme" content="light">
    <title>${escapeHtml(heading)} | Koonage Service Desk</title>
    <style>
      @media only screen and (max-width: 600px) {
        .email-shell { padding: 20px 12px !important; }
        .email-card { padding: 30px 22px !important; }
        .code-value { font-size: 31px !important; letter-spacing: 8px !important; }
      }
    </style>
  </head>
  <body style="margin:0;padding:0;background:#f3f6f4;font-family:Arial,Helvetica,sans-serif;color:#172b27;-webkit-text-size-adjust:100%;">
    <div style="display:none!important;visibility:hidden;opacity:0;color:transparent;height:0;width:0;overflow:hidden;">
      ${escapeHtml(intro)} Your code expires in ${escapeHtml(expiry)}.
    </div>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:#f3f6f4;">
      <tr>
        <td align="center" class="email-shell" style="padding:48px 20px;">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:560px;">
            <tr>
              <td style="padding:0 0 20px 4px;">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td width="34" height="34" align="center" valign="middle" style="width:34px;height:34px;border-radius:9px;background:#183b34;color:#ffffff;font-size:18px;font-weight:bold;">K</td>
                    <td style="padding-left:10px;color:#183b34;font-size:14px;font-weight:bold;letter-spacing:1.2px;">KOONAGE <span style="color:#6a7b75;font-size:11px;font-weight:normal;letter-spacing:1px;">SERVICE DESK</span></td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td class="email-card" style="padding:42px 44px 38px;background:#ffffff;border:1px solid #e2eae6;border-radius:14px;">
                <p style="margin:0 0 10px;color:#59766b;font-size:11px;font-weight:bold;letter-spacing:1.5px;text-transform:uppercase;">Account security</p>
                <h1 style="margin:0;color:#172b27;font-size:27px;line-height:1.25;font-weight:700;">${escapeHtml(heading)}</h1>
                <p style="margin:16px 0 0;color:#52635d;font-size:15px;line-height:1.65;">${escapeHtml(intro)}</p>
                <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin-top:26px;">
                  <tr>
                    <td align="center" style="padding:21px 12px 19px;background:#f5f8f6;border:1px solid #e2eae6;border-radius:10px;">
                      <p style="margin:0 0 9px;color:#71817b;font-size:11px;font-weight:bold;letter-spacing:1.1px;text-transform:uppercase;">Your one-time code</p>
                      <p class="code-value" style="margin:0;color:#183b34;font-family:'Courier New',monospace;font-size:36px;font-weight:bold;letter-spacing:11px;line-height:1.2;">${safeCode}</p>
                    </td>
                  </tr>
                </table>
                <p style="margin:18px 0 0;color:#52635d;font-size:13px;line-height:1.6;">This code expires in <strong style="color:#172b27;">${escapeHtml(expiry)}</strong>. For your security, never share it with anyone.</p>
                <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin-top:24px;">
                  <tr><td style="border-top:1px solid #e8eeeb;font-size:1px;line-height:1px;">&nbsp;</td></tr>
                </table>
                <p style="margin:19px 0 0;color:#71817b;font-size:12px;line-height:1.65;">${escapeHtml(securityNote)}</p>
              </td>
            </tr>
            <tr>
              <td align="center" style="padding:20px 12px 0;color:#87958f;font-size:11px;line-height:1.6;">
                This is an automated message from Koonage Service Desk.<br>
                If you need help, contact your organization’s support team.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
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
  const expiry = `${env.CODE_TTL_MINUTES} minutes`;
  await sendMail({
    to: email,
    subject: "Verify your email address | Koonage Service Desk",
    text: `Your Koonage Service Desk verification code is ${code}. It expires in ${expiry}. If you didn't create an account, you can ignore this email.`,
    html: codeEmailHtml({
      heading: "Verify your email address",
      intro: "Use the one-time code below to verify your email and finish setting up your Service Desk account.",
      code,
      expiry,
      securityNote: "If you didn’t create a Koonage Service Desk account, you can safely ignore this email. No account will be verified without this code.",
    }),
  });
}

export async function sendPasswordResetCode(email: string, code: string): Promise<void> {
  const expiry = `${env.CODE_TTL_MINUTES} minutes`;
  await sendMail({
    to: email,
    subject: "Your password reset code | Koonage Service Desk",
    text: `Your Koonage Service Desk password reset code is ${code}. It expires in ${expiry}. If you didn't request this, ignore this email. Your password won't change unless the code is used.`,
    html: codeEmailHtml({
      heading: "Reset your password",
      intro: "We received a request to reset the password for your Service Desk account. Enter this one-time code in the password reset screen.",
      code,
      expiry,
      securityNote: "If you didn’t request a password reset, you can ignore this email. Your password will stay the same unless this code is used.",
    }),
  });
}
