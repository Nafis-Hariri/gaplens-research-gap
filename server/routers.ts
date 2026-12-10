// ── AGENT-OWNED: tRPC API surface ────────────────────────────────────────────
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { router, publicProcedure, protectedProcedure } from "./_core/trpc";
import { authProvider, registerLocalUser, AuthError, EmailTakenError } from "./_core/auth";
import * as q from "./db";
import { collectBibliometrics } from "./services/bibliometrics";
import { runGapEngine, ENGINE_VERSION } from "./services/gapEngine";
import { FIELDS, RESEARCH_TYPES, type Bibliometrics } from "../shared/gaplens";
import { rateLimit, LIMITS, MAX_ANALYSES_PER_USER } from "./services/rateLimit";
import {
  consumeVerificationToken,
  emailVerificationRequired,
  issueVerificationToken,
} from "./services/emailVerification";

const authRouter = router({
  // Returns the session user plus whether their email is verified. Kept on the
  // business router (not _core) because verification state lives in a business
  // table (`email_verifications`), not in the auth layer.
  me: publicProcedure.query(async ({ ctx }) => {
    if (!ctx.user) return null;
    const emailVerified = await q.isEmailVerified(ctx.user.id);
    return { ...ctx.user, emailVerified };
  }),

  signup: publicProcedure
    .use(rateLimit({ name: "auth.signup", ...LIMITS.signup, message: "Terlalu banyak pendaftaran." }))
    .input(z.object({ email: z.email(), password: z.string().min(8), name: z.string().optional() }))
    .mutation(async ({ ctx, input }) => {
      try {
        const user = await registerLocalUser(input.email, input.password, input.name);
        // Issue (and try to send) a verification link. Delivery failure must not
        // fail registration — the account still exists and the flag is ignored
        // when REQUIRE_EMAIL_VERIFICATION is off.
        const queue = issueVerificationToken(user.id, user.email).then(
          (r) => r,
          (err) => {
            // eslint-disable-next-line no-console
            console.error("[auth.signup] verification issue failed", err);
            return { verifyUrl: "", delivered: false };
          },
        );
        await authProvider().login(ctx.c, input.email, input.password);
        const issued = await queue;
        return { ...user, emailVerified: false, verificationPending: !issued.delivered };
      } catch (e: unknown) {
        if (e instanceof EmailTakenError) throw new TRPCError({ code: "CONFLICT", message: e.message });
        throw e;
      }
    }),

  verifyEmail: publicProcedure
    .input(z.object({ token: z.string().min(1) }))
    .mutation(async ({ input }) => {
      const res = await consumeVerificationToken(input.token);
      if (!res.ok) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: res.reason === "expired" ? "Tautan verifikasi sudah kedaluwarsa." : "Tautan verifikasi tidak valid.",
        });
      }
      return { ok: true };
    }),

  resendVerification: protectedProcedure
    .use(rateLimit({ name: "auth.resendVerification", ...LIMITS.resendVerification, message: "Terlalu sering meminta tautan." }))
    .mutation(async ({ ctx }) => {
      const delivered = await issueVerificationToken(ctx.user.id, ctx.user.email);
      return { delivered: delivered.delivered };
    }),

  login: publicProcedure
    .use(rateLimit({ name: "auth.login", ...LIMITS.login, message: "Terlalu banyak percobaan masuk." }))
    .input(z.object({ email: z.email(), password: z.string() }))
    .mutation(async ({ ctx, input }) => {
      try {
        return await authProvider().login(ctx.c, input.email, input.password);
      } catch (e) {
        if (e instanceof AuthError) throw new TRPCError({ code: "UNAUTHORIZED", message: e.message });
        throw e;
      }
    }),

  logout: publicProcedure.mutation(async ({ ctx }) => {
    await authProvider().logout(ctx.c);
    return { ok: true };
  }),
});

const researchTypeIds = RESEARCH_TYPES.map((r) => r.id) as [string, ...string[]];

const analysesRouter = router({
  list: protectedProcedure
    .input(z.object({ search: z.string().optional(), verdict: z.string().optional() }).optional())
    .query(({ ctx, input }) => q.listAnalysesByOwner(ctx.user.id, input?.search, input?.verdict)),

  get: protectedProcedure.input(z.object({ id: z.uuid() })).query(async ({ ctx, input }) => {
    const row = await q.getAnalysisById(input.id, ctx.user.id);
    if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "Analisis tidak ditemukan." });
    return row;
  }),

  count: protectedProcedure.query(({ ctx }) => q.countAnalysesByOwner(ctx.user.id)),

  create: protectedProcedure
    .use(rateLimit({ name: "analyses.create", ...LIMITS.createAnalysis, by: "user", message: "Kuota analisis per jam tercapai." }))
    .input(
      z.object({
        title: z.string().trim().min(3, "Judul minimal 3 karakter.").max(300, "Judul maksimal 300 karakter."),
        field: z.enum(FIELDS as unknown as [string, ...string[]]),
        researchType: z.enum(researchTypeIds),
        scopeNote: z.string().trim().max(600).optional(),
        forceRefresh: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      // Abuse / cost guards: every analysis fans out to three third-party APIs
      // and stores a large jsonb row, so an unbounded account is a free quota
      // drain. Both checks are cheap reads and run before any outbound call.
      if (emailVerificationRequired() && !(await q.isEmailVerified(ctx.user.id))) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Verifikasi email Anda dulu sebelum membuat analisis.",
        });
      }
      const owned = await q.countAnalysesByOwner(ctx.user.id);
      if (owned >= MAX_ANALYSES_PER_USER) {
        throw new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message: `Batas ${MAX_ANALYSES_PER_USER} analisis per akun tercapai. Hapus beberapa analisis lama dulu.`,
        });
      }

      const scopeNote = input.scopeNote?.trim() ? input.scopeNote.trim() : null;

      // 1. Real bibliometrics from the three open sources (never invented).
      let bibliometrics: Bibliometrics;
      try {
        bibliometrics = await collectBibliometrics(input.title, { force: input.forceRefresh });
      } catch (e) {
        // Even a total service failure must not kill the report — the heuristic
        // engine still runs, and the UI states that no literature data backed it.
        bibliometrics = {
          query: input.title,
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
            reason: `Layanan bibliometrik gagal dijalankan: ${(e as Error).message.slice(0, 160)}`,
          },
          crossCheck: {
            available: false,
            checked: 0,
            matched: 0,
            agreementPct: null,
            abstracts: 0,
            note: "Layanan bibliometrik gagal dijalankan, jadi konfirmasi silang tidak dijalankan.",
          },
          status: [
            { source: "crossref", state: "error", latencyMs: 0, message: "Layanan gagal dijalankan." },
            { source: "openalex", state: "error", latencyMs: 0, message: "Layanan gagal dijalankan." },
            { source: "semanticscholar", state: "error", latencyMs: 0, message: "Layanan gagal dijalankan." },
          ],
          sourcesUsed: [],
          scoreBasis: "heuristic-only",
          notes: ["Tidak ada sumber bibliometrik yang berhasil dihubungi pada percobaan ini."],
        };
      }

      // 2. Heuristic gap engine.
      const engine = runGapEngine({
        title: input.title,
        field: input.field,
        researchType: input.researchType as never,
        scopeNote,
        bibliometrics,
      });

      // 3. Persist.
      const row = await q.createAnalysis({
        ownerId: ctx.user.id,
        title: input.title,
        field: input.field,
        researchType: input.researchType,
        scopeNote,
        opportunityScore: engine.opportunityScore,
        verdict: engine.verdict,
        result: engine.result,
        bibliometrics,
        sourceStatus: bibliometrics.status,
        sourcesUsed: bibliometrics.sourcesUsed,
        scoreBasis: bibliometrics.scoreBasis,
        engineVersion: ENGINE_VERSION,
      });

      return { id: row.id };
    }),

  remove: protectedProcedure.input(z.object({ id: z.uuid() })).mutation(async ({ ctx, input }) => {
    const res = await q.deleteAnalysis(input.id, ctx.user.id);
    if (!res.ok) throw new TRPCError({ code: "NOT_FOUND", message: "Analisis tidak ditemukan." });
    return res;
  }),
});

export const appRouter = router({
  auth: authRouter,
  analyses: analysesRouter,
});

export type AppRouter = typeof appRouter;
