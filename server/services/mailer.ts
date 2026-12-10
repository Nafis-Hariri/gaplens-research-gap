// Outbound email for email verification, decoupled from any single provider.
//
// Production should use RESEND_API_KEY (the public deploy checklist sets this).
// When it is absent — local dev, CI, or an operator who has not wired email yet —
// the mail is NOT silently dropped: the verification link is printed to the
// server log, so the flow stays verifiable end-to-end (tests read the token from
// the DB; a person can read it from the log). `delivered: false` is surfaced so
// callers can tell the user "no email provider configured" rather than promising
// a message that never arrives.
//
// Same process.env note as emailVerification.ts: importing `_core/env` would
// throw at module load when DATABASE_URL is unset, which breaks the frozen
// `test-caller.test.ts` import chain. RESEND_API_KEY / MAIL_FROM are user
// config, not platform-reserved keys.
import { outboundFetch } from "../_core/fetch";

export interface VerificationMail {
  to: string;
  /** Full verification URL including the token. */
  verifyUrl: string;
}

export interface SendResult {
  delivered: boolean;
}

export function mailerConfigured(): boolean {
  return (process.env.RESEND_API_KEY ?? "").trim().length > 0;
}

export async function sendVerificationMail(mail: VerificationMail): Promise<SendResult> {
  const subject = "Verifikasi email GapLens";
  const html = `<p>Klik untuk memverifikasi email akun GapLens Anda:</p><p><a href="${mail.verifyUrl}">${mail.verifyUrl}</a></p><p>Tautan berlaku 24 jam.</p>`;

  if (!mailerConfigured()) {
    // eslint-disable-next-line no-console
    console.info(`[mailer] RESEND_API_KEY tidak diatur — tautan verifikasi (DEV): ${mail.verifyUrl}`);
    return { delivered: false };
  }

  const apiKey = process.env.RESEND_API_KEY ?? "";
  const from = process.env.MAIL_FROM ?? "GapLens <onboarding@resend.dev>";
  const res = await outboundFetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ from, to: mail.to, subject, html }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Resend menolak email (${res.status}): ${body.slice(0, 200)}`);
  }
  return { delivered: true };
}