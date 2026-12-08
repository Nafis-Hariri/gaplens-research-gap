// ── AGENT-OWNED: tRPC API surface ────────────────────────────────────────────
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { router, publicProcedure, protectedProcedure } from "./_core/trpc";
import { authProvider, registerLocalUser, AuthError, EmailTakenError } from "./_core/auth";
import * as q from "./db";
import { collectBibliometrics } from "./services/bibliometrics";
import { runGapEngine, ENGINE_VERSION } from "./services/gapEngine";
import { FIELDS, RESEARCH_TYPES, type Bibliometrics } from "../shared/gaplens";

const authRouter = router({
  me: publicProcedure.query(({ ctx }) => ctx.user),

  signup: publicProcedure
    .input(z.object({ email: z.email(), password: z.string().min(8), name: z.string().optional() }))
    .mutation(async ({ ctx, input }) => {
      try {
        const user = await registerLocalUser(input.email, input.password, input.name);
        await authProvider().login(ctx.c, input.email, input.password);
        return user;
      } catch (e: unknown) {
        if (e instanceof EmailTakenError) throw new TRPCError({ code: "CONFLICT", message: e.message });
        throw e;
      }
    }),

  login: publicProcedure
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
