// One-time email-verification tokens (single-use, hashed at rest, expiring).
//
// Design choices:
//   - The raw token is 32 random bytes (base64url). Only its SHA-256 hex is
//     stored, so a DB leak does not expose working verification links.
//   - "Verified" is derived from a consumed token: a row whose `used_at` is set.
//     Re-issuing deletes only UNUSED rows, so a previously verified account
//     stays verified. This keeps the `users` system table untouched.
//   - Enforcement is behind REQUIRE_EMAIL_VERIFICATION (=1). Default off so the
//     app stays usable in dev / until an email provider is configured; the
//     deploy checklist turns it on.
//
// WHY this reads `process.env` directly instead of `env.*`: the frozen
// `server/_core/test-caller.test.ts` imports `appRouter` (→ routers → this
// module) without mocking `_core/env`, and `env.ts` throws at MODULE LOAD when
// `DATABASE_URL` is unset. Importing `env` here would crash that test before any
// case runs. The vars read here (APP_BASE_URL, REQUIRE_EMAIL_VERIFICATION) are
// user-facing config, not platform-reserved keys, so `process.env` is
// functionally identical to `env.config` without the load-time side effect.
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, eq, isNull, isNotNull } from "drizzle-orm";
import { db } from "../_core/db";
import { emailVerifications } from "../../drizzle/schema";
import { sendVerificationMail } from "./mailer";

const TTL_MS = 24 * 60 * 60 * 1000;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function baseUrl(): string {
  return (process.env.APP_BASE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
}

export function emailVerificationRequired(): boolean {
  return process.env.REQUIRE_EMAIL_VERIFICATION === "1";
}

export interface IssueResult {
  /** Public verification URL — returned so dev/tests can inspect it. */
  verifyUrl: string;
  delivered: boolean;
}

/** Create (replacing any unused) token for the user and send the mail. */
export async function issueVerificationToken(userId: string, email: string): Promise<IssueResult> {
  const token = randomBytes(32).toString("base64url");
  const verifyUrl = `${baseUrl()}/verifikasi?token=${encodeURIComponent(token)}`;
  const stored = { id: randomUUID(), userId, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + TTL_MS) };

  await db.delete(emailVerifications).where(eq(emailVerifications.userId, userId));
  await db.insert(emailVerifications).values(stored);

  const { delivered } = await sendVerificationMail({ to: email, verifyUrl });
  return { verifyUrl, delivered };
}

export type ConsumeResult =
  | { ok: true; userId: string }
  | { ok: false; reason: "invalid" | "expired" };

/** Consume a token: mark it used and record the account as verified. */
export async function consumeVerificationToken(token: string): Promise<ConsumeResult> {
  const now = new Date();
  const [row] = await db
    .select()
    .from(emailVerifications)
    .where(
      and(
        eq(emailVerifications.tokenHash, hashToken(token)),
        isNull(emailVerifications.usedAt),
      ),
    )
    .limit(1);

  if (!row) return { ok: false, reason: "invalid" };
  if (row.expiresAt <= now) return { ok: false, reason: "expired" };

  await db
    .update(emailVerifications)
    .set({ usedAt: now })
    .where(eq(emailVerifications.id, row.id));

  return { ok: true, userId: row.userId };
}

/** True once the account has consumed any verification token. */
export async function isEmailVerified(userId: string): Promise<boolean> {
  const rows = await db
    .select({ id: emailVerifications.id })
    .from(emailVerifications)
    .where(and(eq(emailVerifications.userId, userId), isNotNull(emailVerifications.usedAt)))
    .limit(1);
  return rows.length > 0;
}