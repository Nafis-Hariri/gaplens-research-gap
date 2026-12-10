import { beforeEach, describe, expect, it, vi } from "vitest";
import { TRPCError } from "@trpc/server";
import { makeCaller } from "./_core/test-caller";
import { resetRateLimits, LIMITS, MAX_ANALYSES_PER_USER } from "./services/rateLimit";

// Public-deployment guards on the business router: brute-force throttling and
// the email-verification gate. Everything with a runtime dependency (db, auth,
// mailer) is mocked so this file stays offline and deterministic.

vi.mock("./_core/auth", () => {
  class AuthError extends Error {}
  class EmailTakenError extends AuthError {}
  return {
    authProvider: () => ({ login: vi.fn(async () => ({ id: "u" })), logout: vi.fn(), getSession: vi.fn() }),
    registerLocalUser: vi.fn(async () => ({ id: "u", email: "a@b.co", name: null, role: "user" })),
    AuthError,
    EmailTakenError,
  };
});

vi.mock("./_core/storage", () => ({
  storageCommit: vi.fn(),
  storageDeleteOwned: vi.fn(),
  storageListByOwner: vi.fn(),
  storagePutUrl: vi.fn(),
  StorageError: class StorageError extends Error {
    code: string;
    constructor(message: string, code: string) {
      super(message);
      this.code = code;
    }
  },
}));

vi.mock("./services/bibliometrics", () => ({
  collectBibliometrics: vi.fn(async () => ({
    status: [],
    sourcesUsed: [],
    scoreBasis: "heuristic-only",
    notes: [],
  })),
}));

vi.mock("./services/gapEngine", () => ({
  runGapEngine: vi.fn(() => ({ opportunityScore: 42, verdict: "cukup", result: {} })),
  ENGINE_VERSION: "test",
}));

vi.mock("./services/emailVerification", () => ({
  issueVerificationToken: vi.fn(async () => ({ verifyUrl: "", delivered: true })),
  consumeVerificationToken: vi.fn(async () => ({ ok: true, userId: "u" })),
  emailVerificationRequired: vi.fn(() => false),
}));

vi.mock("./db", () => ({
  listAnalysesByOwner: vi.fn(async () => []),
  getAnalysisById: vi.fn(async () => null),
  createAnalysis: vi.fn(async () => ({ id: "created-1" })),
  deleteAnalysis: vi.fn(async () => ({ ok: true })),
  countAnalysesByOwner: vi.fn(async () => 0),
  isEmailVerified: vi.fn(async () => false),
}));

const db = await import("./db");
const { emailVerificationRequired } = await import("./services/emailVerification");

function callerFor(ip: string, user: { id: string } | null = null) {
  const c = {
    req: {
      header: (name: string) => (name === "x-forwarded-for" ? ip : undefined),
    },
  };
  return makeCaller({ c: c as never, db: {} as never, user: user as never });
}

const INPUT = {
  title: "Judul analisis uji coba",
  field: "Teknologi Informasi & Ilmu Komputer",
  researchType: "skripsi",
};

describe("public deployment guards", () => {
  beforeEach(() => {
    resetRateLimits();
    vi.mocked(db.isEmailVerified).mockResolvedValue(false);
    vi.mocked(db.countAnalysesByOwner).mockResolvedValue(0);
    vi.mocked(emailVerificationRequired).mockReturnValue(false);
  });

  it("throttles login per IP after the configured limit", async () => {
    const caller = callerFor("203.0.113.7");
    for (let i = 0; i < LIMITS.login.limit; i++) {
      await caller.auth.login({ email: "a@b.co", password: "x" }).catch(() => {});
    }
    const err = await caller.auth.login({ email: "a@b.co", password: "x" }).catch((e) => e);
    expect(err).toBeInstanceOf(TRPCError);
    expect((err as TRPCError).code).toBe("TOO_MANY_REQUESTS");
    expect((err as TRPCError).message).toMatch(/Terlalu banyak percobaan masuk/);
  });

  it("counts signup attempts separately per IP", async () => {
    const a = callerFor("198.51.100.1");
    const b = callerFor("198.51.100.2");
    for (let i = 0; i < LIMITS.signup.limit; i++) {
      await a.auth.signup({ email: `a${i}@b.co`, password: "hunter2hunter2" });
    }
    const blockedA = await a.auth.signup({ email: "z@b.co", password: "hunter2hunter2" }).catch((e) => e);
    const okB = await b.auth.signup({ email: "b@b.co", password: "hunter2hunter2" }).catch((e) => e);
    expect((blockedA as TRPCError).code).toBe("TOO_MANY_REQUESTS");
    expect(okB).not.toBeInstanceOf(TRPCError);
  });

  it("blocks analysis creation until the email is verified when enforcement is on", async () => {
    vi.mocked(emailVerificationRequired).mockReturnValue(true);
    vi.mocked(db.isEmailVerified).mockResolvedValue(false);
    const caller = callerFor("203.0.113.9", { id: "user-1" });
    const err = await caller.analyses.create(INPUT).catch((e) => e);
    expect(err).toBeInstanceOf(TRPCError);
    expect((err as TRPCError).code).toBe("FORBIDDEN");
    expect((err as TRPCError).message).toMatch(/Verifikasi email/);
  });

  it("blocks analysis creation once the per-account cap is reached", async () => {
    vi.mocked(db.isEmailVerified).mockResolvedValue(true);
    vi.mocked(db.countAnalysesByOwner).mockResolvedValue(MAX_ANALYSES_PER_USER);
    const caller = callerFor("203.0.113.10", { id: "user-1" });
    const err = await caller.analyses.create(INPUT).catch((e) => e);
    expect(err).toBeInstanceOf(TRPCError);
    expect((err as TRPCError).code).toBe("TOO_MANY_REQUESTS");
    expect((err as TRPCError).message).toMatch(/Batas/);
  });

  it("allows analysis creation for a verified account under the cap", async () => {
    vi.mocked(emailVerificationRequired).mockReturnValue(true);
    vi.mocked(db.isEmailVerified).mockResolvedValue(true);
    vi.mocked(db.countAnalysesByOwner).mockResolvedValue(0);
    const caller = callerFor("203.0.113.11", { id: "user-1" });
    const res = await caller.analyses.create(INPUT);
    expect(res).toEqual({ id: "created-1" });
  });
});