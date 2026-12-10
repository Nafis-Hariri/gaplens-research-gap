import { describe, expect, it, vi } from "vitest";
import { TRPCError } from "@trpc/server";
import { makeCaller } from "./_core/test-caller";

// Mock every _core module routers.ts touches (see server/_core/test-caller.ts).
vi.mock("./_core/auth", () => {
  class AuthError extends Error {}
  return {
    authProvider: () => ({ login: vi.fn(), logout: vi.fn(), getSession: vi.fn() }),
    registerLocalUser: vi.fn(),
    AuthError,
    EmailTakenError: class EmailTakenError extends AuthError {},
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

// The bibliometric service is the only outbound dependency of the analyses
// router. Mocking it keeps these tests offline and deterministic; the real
// three-source behaviour is exercised end-to-end against the live preview.
vi.mock("./services/bibliometrics", () => ({
  collectBibliometrics: vi.fn(),
}));

// Email verification pulls in _core/db → _core/env, which would require a live
// DATABASE_URL/JWT_SECRET at import time. It is mocked here for the same reason
// bibliometrics is, and exercised directly in emailVerification.test.ts.
vi.mock("./services/emailVerification", () => ({
  issueVerificationToken: vi.fn(async () => ({ verifyUrl: "", delivered: true })),
  consumeVerificationToken: vi.fn(async () => ({ ok: true, userId: "u" })),
  emailVerificationRequired: () => false,
}));

// Rate limiting imports _core/trpc (real) but no env; leave it real so the
// no-op-when-no-context path is exercised by the callers here (ctx.c is {}).
vi.mock("./db", () => ({
  listAnalysesByOwner: vi.fn(),
  getAnalysisById: vi.fn(),
  createAnalysis: vi.fn(),
  deleteAnalysis: vi.fn(),
  countAnalysesByOwner: vi.fn(),
  isEmailVerified: vi.fn(async () => false),
}));

const { collectBibliometrics } = await import("./services/bibliometrics");
const db = await import("./db");
const { registerLocalUser, EmailTakenError } = await import("./_core/auth");

const USER_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_ID = "22222222-2222-4222-8222-222222222222";
const USER = { id: USER_ID } as never;
const OTHER = { id: OTHER_ID } as never;

function emptyBib(overrides: Record<string, unknown> = {}) {
  return {
    query: "q",
    fetchedAt: new Date().toISOString(),
    counts: { crossref: null, openalex: null, semanticscholar: null },
    countRange: null,
    trend: [],
    growth5y: null,
    journals: [],
    recent: [],
    citations: {
      available: false,
      medianCitations: null,
      pctUncited: null,
      topCited: null,
      percentile: null,
      sampleSize: 0,
      reason: "tidak tersedia",
    },
    crossCheck: {
      available: false,
      checked: 0,
      matched: 0,
      agreementPct: null,
      abstracts: 0,
      note: "tidak tersedia",
    },
    status: [
      { source: "crossref", state: "error", latencyMs: 0 },
      { source: "openalex", state: "error", latencyMs: 0 },
      { source: "semanticscholar", state: "not_configured", latencyMs: 0 },
    ],
    sourcesUsed: [],
    scoreBasis: "heuristic-only",
    notes: [],
    ...overrides,
  };
}

describe("analyses.create", () => {
  it("persists an owner-scoped row and returns its id", async () => {
    vi.mocked(collectBibliometrics).mockResolvedValueOnce(emptyBib() as never);
    vi.mocked(db.createAnalysis).mockResolvedValueOnce({ id: "row-1" } as never);

    const caller = makeCaller({ c: {} as never, db: {} as never, user: USER });
    const res = await caller.analyses.create({
      title: "Pengaruh gamifikasi terhadap keterlibatan mahasiswa",
      field: "Pendidikan",
      researchType: "skripsi",
    });

    expect(res).toEqual({ id: "row-1" });
    const arg = vi.mocked(db.createAnalysis).mock.calls[0][0];
    expect(arg.ownerId).toBe(USER_ID);
    expect(arg.engineVersion).toBe("2.0.0");
    expect(arg.opportunityScore).toBeGreaterThanOrEqual(0);
    expect(arg.opportunityScore).toBeLessThanOrEqual(100);
    expect(arg.sourcesUsed).toEqual([]);
    expect(arg.scoreBasis).toBe("heuristic-only");
  });

  it("still produces a report when every bibliometric source fails", async () => {
    vi.mocked(collectBibliometrics).mockRejectedValueOnce(new Error("network down"));
    vi.mocked(db.createAnalysis).mockResolvedValueOnce({ id: "row-2" } as never);

    const caller = makeCaller({ c: {} as never, db: {} as never, user: USER });
    const res = await caller.analyses.create({
      title: "Efektivitas telemedicine terhadap kepatuhan pasien hipertensi",
      field: "Kesehatan & Kedokteran",
      researchType: "tesis",
    });

    expect(res).toEqual({ id: "row-2" });
    const arg = vi.mocked(db.createAnalysis).mock.calls[0][0];
    expect(arg.scoreBasis).toBe("heuristic-only");
    expect(arg.sourcesUsed).toEqual([]);
    // The heuristic payload is still complete — 7 gaps, 5 questions.
    const result = arg.result as { gaps: unknown[]; questions: unknown[] };
    expect(result.gaps).toHaveLength(7);
    expect(result.questions).toHaveLength(5);
  });

  it("rejects a title shorter than 3 characters", async () => {
    const caller = makeCaller({ c: {} as never, db: {} as never, user: USER });
    const err = await caller.analyses
      .create({ title: "ab", field: "Pendidikan", researchType: "skripsi" })
      .catch((e) => e);
    expect(err).toBeInstanceOf(TRPCError);
    expect((err as TRPCError).code).toBe("BAD_REQUEST");
  });

  it("requires a session", async () => {
    const caller = makeCaller({ c: {} as never, db: {} as never, user: null });
    const err = await caller.analyses
      .create({ title: "Judul yang cukup panjang", field: "Pendidikan", researchType: "skripsi" })
      .catch((e) => e);
    expect(err).toBeInstanceOf(TRPCError);
    expect((err as TRPCError).code).toBe("UNAUTHORIZED");
  });
});

describe("analyses.get", () => {
  it("returns 404 for a row owned by someone else", async () => {
    vi.mocked(db.getAnalysisById).mockResolvedValueOnce(null as never);
    const caller = makeCaller({ c: {} as never, db: {} as never, user: OTHER });
    const err = await caller.analyses
      .get({ id: "33333333-3333-4333-8333-333333333333" })
      .catch((e) => e);
    expect(err).toBeInstanceOf(TRPCError);
    expect((err as TRPCError).code).toBe("NOT_FOUND");
    // The query is owner-scoped: the caller's own id is what reaches the DB.
    expect(vi.mocked(db.getAnalysisById).mock.calls[0][1]).toBe(OTHER_ID);
  });
});

describe("analyses.remove", () => {
  it("maps a missing row to NOT_FOUND rather than a silent success", async () => {
    vi.mocked(db.deleteAnalysis).mockResolvedValueOnce({ ok: false });
    const caller = makeCaller({ c: {} as never, db: {} as never, user: USER });
    const err = await caller.analyses
      .remove({ id: "44444444-4444-4444-8444-444444444444" })
      .catch((e) => e);
    expect(err).toBeInstanceOf(TRPCError);
    expect((err as TRPCError).code).toBe("NOT_FOUND");
  });
});

describe("auth.signup", () => {
  it("maps an already-registered email to CONFLICT, not a 500", async () => {
    vi.mocked(registerLocalUser).mockRejectedValueOnce(
      new EmailTakenError("Email ini sudah terdaftar — coba masuk."),
    );
    const caller = makeCaller({ c: {} as never, db: {} as never, user: null });
    const err = await caller.auth
      .signup({ email: "a@b.co", password: "hunter2hunter2" })
      .catch((e) => e);
    expect(err).toBeInstanceOf(TRPCError);
    expect((err as TRPCError).code).toBe("CONFLICT");
    expect((err as TRPCError).message).not.toMatch(/insert into|Failed query|params:/);
  });
});
