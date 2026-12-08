import { describe, expect, it } from "vitest";
import { runGapEngine, extractKeywords, ENGINE_VERSION } from "./gapEngine";
import { normalizeDoi } from "./doi";
import type { Bibliometrics } from "../../shared/gaplens";

function bib(overrides: Partial<Bibliometrics> = {}): Bibliometrics {
  return {
    query: "q",
    fetchedAt: new Date().toISOString(),
    counts: { crossref: 1_200_000, openalex: 430_000, semanticscholar: 90_000 },
    countRange: { min: 90_000, max: 1_200_000 },
    trend: [],
    growth5y: { median: 0.4, perSource: { crossref: 0.4, openalex: 0.35 } },
    journals: [],
    recent: [],
    citations: {
      available: true,
      medianCitations: 42,
      pctUncited: 18,
      topCited: { title: "x", doi: "10.1/x", citations: 900 },
      percentile: 88,
      sampleSize: 20,
    },
    crossCheck: {
      available: true,
      checked: 20,
      matched: 18,
      agreementPct: 83,
      abstracts: 15,
      note: "Semantic Scholar mengenali 18 dari 20 DOI.",
    },
    status: [
      { source: "crossref", state: "ok", latencyMs: 800 },
      { source: "openalex", state: "ok", latencyMs: 1100 },
      { source: "semanticscholar", state: "rate_limited", latencyMs: 200, httpStatus: 429 },
    ],
    sourcesUsed: ["crossref", "openalex"],
    scoreBasis: "full",
    notes: [],
    ...overrides,
  };
}

const base = {
  title: "Pengaruh gamifikasi terhadap keterlibatan mahasiswa dalam pembelajaran daring",
  field: "Pendidikan",
  researchType: "skripsi" as const,
  scopeNote: null,
};

describe("runGapEngine", () => {
  it("always returns all seven gap types with a 0–100 score", () => {
    const { result } = runGapEngine({ ...base, bibliometrics: bib() });
    expect(result.gaps).toHaveLength(7);
    for (const g of result.gaps) {
      expect(g.score).toBeGreaterThanOrEqual(0);
      expect(g.score).toBeLessThanOrEqual(100);
      expect(g.drivers.length).toBeGreaterThan(0);
      expect(g.howToClose.length).toBeGreaterThan(10);
    }
  });

  it("detects population, intervention and outcome from a well-formed title", () => {
    const { result } = runGapEngine({ ...base, bibliometrics: bib() });
    const byKey = Object.fromEntries(result.picos.map((p) => [p.key, p]));
    expect(byKey.population.detected).toBe(true);
    expect(byKey.population.value).toBe("mahasiswa");
    expect(byKey.intervention.detected).toBe(true);
    expect(byKey.outcome.detected).toBe(true);
    // No comparison and no design stated — those stay open.
    expect(byKey.comparison.detected).toBe(false);
    expect(byKey.design.detected).toBe(false);
  });

  it("scores a bare topic higher on structural gaps than a fully specified title", () => {
    const bare = runGapEngine({
      title: "Literasi keuangan",
      field: "Ekonomi & Keuangan",
      researchType: "skripsi",
      scopeNote: null,
      bibliometrics: bib(),
    });
    const full = runGapEngine({
      title:
        "Pengaruh literasi keuangan terhadap perilaku investasi mahasiswa: studi komparasi kuantitatif antara universitas negeri dan swasta di Indonesia",
      field: "Ekonomi & Keuangan",
      researchType: "skripsi",
      scopeNote: "Mahasiswa semester 4–8 di Surabaya",
      bibliometrics: bib(),
    });
    const bareKnowledge = bare.result.gaps.find((g) => g.id === "knowledge")!.score;
    const fullKnowledge = full.result.gaps.find((g) => g.id === "knowledge")!.score;
    expect(bareKnowledge).toBeGreaterThan(fullKnowledge);
  });

  it("produces 5 questions, each linked to a real gap type", () => {
    const { result } = runGapEngine({ ...base, bibliometrics: bib() });
    expect(result.questions).toHaveLength(5);
    const ids = result.gaps.map((g) => g.id);
    for (const q of result.questions) {
      expect(ids).toContain(q.gapId);
      expect(q.question.length).toBeGreaterThan(20);
    }
  });

  it("keeps the opportunity score in range with and without bibliometrics", () => {
    const withBib = runGapEngine({ ...base, bibliometrics: bib() });
    const without = runGapEngine({ ...base, bibliometrics: null });
    for (const r of [withBib, without]) {
      expect(r.opportunityScore).toBeGreaterThanOrEqual(0);
      expect(r.opportunityScore).toBeLessThanOrEqual(100);
      expect(["lemah", "cukup", "kuat", "sangat-kuat"]).toContain(r.verdict);
    }
    // With no data the third verdict sentence must say so, not invent a volume.
    expect(without.result.verdictSentences[2]).toMatch(/murni struktural/i);
  });

  it("builds three copyable Boolean strings", () => {
    const { result } = runGapEngine({ ...base, bibliometrics: bib() });
    expect(result.searchStrings).toHaveLength(3);
    for (const s of result.searchStrings) {
      expect(s.query.length).toBeGreaterThan(3);
      expect(s.label.length).toBeGreaterThan(0);
    }
  });

  it("exposes the engine version", () => {
    expect(ENGINE_VERSION).toBe("2.0.0");
  });
});

describe("extractKeywords", () => {
  it("drops stopwords and keeps meaningful terms", () => {
    const kws = extractKeywords("Pengaruh gamifikasi terhadap keterlibatan mahasiswa", "Pendidikan");
    expect(kws).toContain("gamifikasi");
    expect(kws).toContain("keterlibatan");
    expect(kws).not.toContain("terhadap");
    expect(kws).not.toContain("pengaruh");
  });
});

describe("normalizeDoi", () => {
  it("strips URL prefixes, lowercases, and trims trailing punctuation", () => {
    expect(normalizeDoi("https://doi.org/10.1111/J.1365-2648.2007.04569.X")).toBe(
      "10.1111/j.1365-2648.2007.04569.x",
    );
    expect(normalizeDoi("doi: 10.1000/ABC.")).toBe("10.1000/abc");
    expect(normalizeDoi(null)).toBeNull();
    expect(normalizeDoi("")).toBeNull();
  });
});
