// ── AGENT-OWNED: business data-access ────────────────────────────────────────
import { and, desc, eq, ilike, sql } from "drizzle-orm";
import { db } from "./_core/db";
import { analyses } from "../drizzle/schema";

export type AnalysisRow = typeof analyses.$inferSelect;

export async function listAnalysesByOwner(ownerId: string, search?: string, verdict?: string) {
  const conditions = [eq(analyses.ownerId, ownerId)];
  if (search && search.trim()) conditions.push(ilike(analyses.title, `%${search.trim()}%`));
  if (verdict && verdict !== "all") conditions.push(eq(analyses.verdict, verdict));

  return db
    .select({
      id: analyses.id,
      title: analyses.title,
      field: analyses.field,
      researchType: analyses.researchType,
      opportunityScore: analyses.opportunityScore,
      verdict: analyses.verdict,
      scoreBasis: analyses.scoreBasis,
      sourcesUsed: analyses.sourcesUsed,
      createdAt: analyses.createdAt,
    })
    .from(analyses)
    .where(and(...conditions))
    .orderBy(desc(analyses.createdAt))
    .limit(200);
}

export async function getAnalysisById(id: string, ownerId: string) {
  const rows = await db
    .select()
    .from(analyses)
    .where(and(eq(analyses.id, id), eq(analyses.ownerId, ownerId)))
    .limit(1);
  return rows[0] ?? null;
}

export interface CreateAnalysisInput {
  ownerId: string;
  title: string;
  field: string;
  researchType: string;
  scopeNote: string | null;
  opportunityScore: number;
  verdict: string;
  result: unknown;
  bibliometrics: unknown;
  sourceStatus: unknown;
  sourcesUsed: string[];
  scoreBasis: string;
  engineVersion: string;
}

export async function createAnalysis(input: CreateAnalysisInput) {
  const [row] = await db
    .insert(analyses)
    .values({
      ownerId: input.ownerId,
      title: input.title,
      field: input.field,
      researchType: input.researchType,
      scopeNote: input.scopeNote,
      opportunityScore: input.opportunityScore,
      verdict: input.verdict,
      result: input.result as object,
      bibliometrics: input.bibliometrics as object,
      sourceStatus: input.sourceStatus as object,
      sourcesUsed: input.sourcesUsed,
      scoreBasis: input.scoreBasis,
      engineVersion: input.engineVersion,
    })
    .returning();
  return row;
}

export async function deleteAnalysis(id: string, ownerId: string) {
  const rows = await db
    .delete(analyses)
    .where(and(eq(analyses.id, id), eq(analyses.ownerId, ownerId)))
    .returning({ id: analyses.id });
  return { ok: rows.length > 0 };
}

export async function countAnalysesByOwner(ownerId: string) {
  const rows = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(analyses)
    .where(eq(analyses.ownerId, ownerId));
  return rows[0]?.n ?? 0;
}
