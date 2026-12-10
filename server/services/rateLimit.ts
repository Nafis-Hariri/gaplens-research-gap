// In-process fixed-window rate limiter for the public deployment.
//
// WHY THIS EXISTS: before going public the app had no throttle at all. Every
// `analyses.create` fans out to three free third-party APIs (Crossref, OpenAlex,
// Semantic Scholar); a single anonymous visitor could burn the shared quota for
// everyone. Signup/login were likewise unbounded, so credential stuffing and
// mass account creation were free.
//
// SCOPE / LIMITS OF THIS IMPLEMENTATION (be honest about them):
//   - State is a Map in THIS process. It resets on restart and does not span
//     replicas. For a single Cloud Run instance with min-instances=1 this is the
//     whole requirement; a multi-replica or serverless-per-request deployment
//     must move the counter to Postgres/Redis. Nothing else in the app needs
//     cross-process state, so this is a deliberate, documented trade-off.
//   - The client key is the FIRST hop of `x-forwarded-for` (falling back to
//     `x-real-ip`). A client that forges that header can rotate keys and mostly
//     bypass the IP limit. This is a cost/abuse brake, not an auth boundary; the
//     authenticated (`by: "user"`) limit is not spoofable.
//
// The middleware no-ops when there is no Hono request context (`ctx.c`), which
// is how router unit tests and platform job callbacks call procedures. Real
// HTTP requests always carry it.
import { TRPCError } from "@trpc/server";
import { middleware } from "../_core/trpc";

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();
let lastSweep = 0;

/** Drop expired buckets so the Map cannot grow without bound. */
function sweep(now: number) {
  if (now - lastSweep < 60_000) return;
  lastSweep = now;
  for (const [key, b] of buckets) {
    if (b.resetAt <= now) buckets.delete(key);
  }
}

export interface RateDecision {
  ok: boolean;
  retryAfterMs: number;
  remaining: number;
}

/** Pure-ish fixed-window check. Exported for direct unit testing. */
export function check(key: string, limit: number, windowMs: number, now = Date.now()): RateDecision {
  sweep(now);
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, retryAfterMs: 0, remaining: limit - 1 };
  }
  if (b.count >= limit) {
    return { ok: false, retryAfterMs: b.resetAt - now, remaining: 0 };
  }
  b.count += 1;
  return { ok: true, retryAfterMs: 0, remaining: limit - b.count };
}

/** Test hook: clear all counters between assertions. */
export function resetRateLimits(): void {
  buckets.clear();
  lastSweep = 0;
}

function clientKey(prefix: string, ip: string | undefined, userId: string | undefined): string {
  // Authenticated identity wins when the procedure is behind protectedProcedure
  // AND the caller asked for a per-user bucket.
  return userId ? `${prefix}:u:${userId}` : `${prefix}:ip:${ip ?? "unknown"}`;
}

function clientIp(header: (name: string) => string | undefined): string | undefined {
  const fwd = header("x-forwarded-for");
  const first = fwd?.split(",")[0]?.trim();
  return first || header("x-real-ip")?.trim() || undefined;
}

export interface RateLimitOptions {
  /** Bucket namespace — use "<router>.<procedure>" so limits do not bleed. */
  name: string;
  limit: number;
  windowMs: number;
  /** Bucket per authenticated user instead of per IP (requires ctx.user). */
  by?: "ip" | "user";
  /** User-facing Indonesian message; a retry hint is appended. */
  message?: string;
}

export function rateLimit(opts: RateLimitOptions) {
  return middleware(({ ctx, next }) => {
    const c = ctx.c;
    if (!c?.req) return next(); // no HTTP context (unit test / job callback)

    const header = (n: string) => c.req.header(n);
    const ip = clientIp(header);
    const userId = opts.by === "user" ? ctx.user?.id : undefined;
    const key = clientKey(opts.name, ip, userId);

    const decision = check(key, opts.limit, opts.windowMs);
    if (!decision.ok) {
      const secs = Math.max(1, Math.ceil(decision.retryAfterMs / 1000));
      const base = opts.message ?? "Terlalu banyak permintaan.";
      throw new TRPCError({
        code: "TOO_MANY_REQUESTS",
        message: `${base} Coba lagi dalam ${secs} detik.`,
      });
    }
    return next();
  });
}

/** Convenience map for a readable N-procedures-per-window config. */
export const LIMITS = {
  signup: { windowMs: 15 * 60_000, limit: 5 },
  login: { windowMs: 15 * 60_000, limit: 10 },
  createAnalysis: { windowMs: 60 * 60_000, limit: 20 },
  resendVerification: { windowMs: 15 * 60_000, limit: 3 },
} as const;

/** Maximum stored analyses per account — bounds storage and third-party spend. */
export const MAX_ANALYSES_PER_USER = 200;