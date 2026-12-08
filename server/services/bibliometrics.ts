// ─────────────────────────────────────────────────────────────────────────────
// Three-source bibliometric service (Crossref + OpenAlex + Semantic Scholar).
//
// Rules enforced here (spec §5):
//  • Counts are NEVER summed — three indices overlap. We report each source's
//    own number plus a min–max range explicitly labelled "not a sum".
//  • Citations come from OpenAlex ONLY. If OpenAlex fails, the citation block
//    says so; no other source is substituted.
//  • A failing source never cancels the report. Each source carries its own
//    status, and the aggregate decides `scoreBasis`.
//  • No invented numbers. A block with no data renders empty with a reason.
//  • Google Scholar is never called — it is an outbound link only.
// ─────────────────────────────────────────────────────────────────────────────
import { createHash } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { db } from "../_core/db";
import { sourceCache } from "../../drizzle/schema";
import { outboundFetch } from "../_core/fetch";
import { normalizeDoi, normalizeVenue } from "./doi";

export { normalizeDoi } from "./doi";
import type {
  Bibliometrics,
  CitationBlock,
  CrossCheck,
  JournalRow,
  RecentRow,
  SourceName,
  SourceState,
  SourceStatus,
  TrendPoint,
} from "../../shared/gaplens";

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const CROSSREF_GAP_MS = 1200; // measured: x-rate-limit-limit 3, interval 1s
const TOTAL_BUDGET_MS = 20_000;
// S2 runs after Crossref/OpenAlex, so it gets its own budget on top of theirs.
// 3 attempts with backoff (1.5 s + 3 s) plus a 12 s request can reach ~18 s.
const S2_BUDGET_MS = 20_000;

// ── helpers ──────────────────────────────────────────────────────────────────
function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function median(nums: number[]): number {
  if (!nums.length) return 0;
  const s = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

// env is imported LAZILY, inside the helpers that need it. A static import of
// ../_core/env would run its module-level `required("DATABASE_URL")` the moment
// this file is loaded — which breaks any unit test that imports a pure helper
// from here. AGENT.md says the same thing for a different reason: call env where
// you use it, so one unset variable cannot take down the whole module.
async function contactEmail(): Promise<string> {
  try {
    const { env } = await import("../_core/env");
    return env.config("CONTACT_EMAIL", "gaplens@example.org");
  } catch {
    return "gaplens@example.org";
  }
}

async function optionalSecret(name: string): Promise<string | null> {
  try {
    const { env } = await import("../_core/env");
    const v = env.secret(name);
    return v && v.trim() ? v.trim() : null;
  } catch {
    return null;
  }
}

interface FetchOutcome<T> {
  ok: boolean;
  data: T | null;
  state: SourceState;
  httpStatus?: number;
  message?: string;
  latencyMs: number;
  cached?: boolean;
}

function classifyHttp(status: number): SourceState {
  if (status === 429) return "rate_limited";
  if (status === 403 || status === 401) return "forbidden";
  if (status >= 500) return "error";
  if (status >= 400) return "error";
  return "ok";
}

// ── cache ────────────────────────────────────────────────────────────────────
function cacheKeyFor(source: SourceName, query: string, params: string): string {
  return createHash("sha256").update(`${source}|${query}|${params}`).digest("hex");
}

async function readCache<T>(key: string): Promise<T | null> {
  try {
    const cutoff = new Date(Date.now() - CACHE_TTL_MS);
    const rows = await db
      .select()
      .from(sourceCache)
      .where(and(eq(sourceCache.cacheKey, key), gt(sourceCache.fetchedAt, cutoff)))
      .limit(1);
    return rows.length ? (rows[0].payload as T) : null;
  } catch {
    return null; // cache is an optimisation, never a hard dependency
  }
}

async function writeCache(key: string, source: SourceName, payload: unknown): Promise<void> {
  try {
    await db
      .insert(sourceCache)
      .values({ cacheKey: key, source, payload: payload as object })
      .onConflictDoUpdate({
        target: sourceCache.cacheKey,
        set: { payload: payload as object, fetchedAt: new Date() },
      });
  } catch {
    /* ignore — a failed cache write must not fail the analysis */
  }
}

// ── Crossref ─────────────────────────────────────────────────────────────────
interface CrossrefPayload {
  total: number | null;
  years: Record<string, number>;
  containers: Array<{ name: string; count: number }>;
  recent: Array<{ doi: string | null; title: string; year: number | null; venue: string | null; citations: number | null }>;
}

async function fetchCrossref(query: string, force: boolean): Promise<FetchOutcome<CrossrefPayload>> {
  const started = Date.now();
  const key = cacheKeyFor("crossref", query, "v5");
  if (!force) {
    const hit = await readCache<CrossrefPayload>(key);
    if (hit) return { ok: true, data: hit, state: "ok", latencyMs: 0, cached: true };
  }

  const mailto = await contactEmail();
  const thisYear = new Date().getFullYear();
  const base = "https://api.crossref.org/works";
  const q = encodeURIComponent(query);

  const payload: CrossrefPayload = { total: null, years: {}, containers: [], recent: [] };
  let lastStatus: number | undefined;
  let lastMessage: string | undefined;

  // Request 1 — count + year facet + container facet (one call, three signals).
  // query.title, not query.bibliographic: the latter matches on any field with OR
  // semantics and returned 1.16M hits for a 7-word Indonesian title, which is not
  // a usable signal. Even query.title is a relevance estimate, not an exact count —
  // the UI labels Crossref's number as an estimate for that reason.
  const url1 = `${base}?query.title=${q}&rows=0&facet=published:1990-${thisYear},container-title:*&mailto=${encodeURIComponent(mailto)}`;
  try {
    const res = await outboundFetch(url1, { timeoutMs: 8000, headers: { "User-Agent": `GapLens/2.0 (mailto:${mailto})` } });
    lastStatus = res.status;
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      return {
        ok: false,
        data: null,
        state: classifyHttp(res.status),
        httpStatus: res.status,
        message: body.slice(0, 200) || `HTTP ${res.status}`,
        latencyMs: Date.now() - started,
      };
    }
    const json = (await res.json()) as {
      message?: {
        "total-results"?: number;
        facets?: Record<string, { values?: Record<string, number> }>;
      };
    };
    const msg = json.message ?? {};
    payload.total = typeof msg["total-results"] === "number" ? msg["total-results"] : null;
    const yearFacet = msg.facets?.published?.values ?? {};
    for (const [y, c] of Object.entries(yearFacet)) {
      const n = Number(y);
      if (Number.isFinite(n) && n >= 1990 && n <= thisYear) payload.years[y] = c;
    }
    const ctFacet = msg.facets?.["container-title"]?.values ?? {};
    payload.containers = Object.entries(ctFacet)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 25);
  } catch (e) {
    const aborted = e instanceof Error && (e.name === "AbortError" || /abort/i.test(e.message));
    return {
      ok: false,
      data: null,
      state: aborted ? "timeout" : "error",
      message: aborted ? "Tidak ada respons dalam 8 detik." : (e as Error).message.slice(0, 200),
      latencyMs: Date.now() - started,
    };
  }

  // Request 2 — recent publications. Serial with a gap: Crossref allows 3/s but
  // concurrency 3, and a burst still trips 429 in practice.
  //
  // NOT sort=published: that ranks by date and throws relevance away — measured,
  // it returned eight 2027-dated papers about particle-size analysis and defence
  // procurement for a gamification query. Relevance order + a date filter, then
  // sorted by year locally, keeps the papers on-topic.
  await sleep(CROSSREF_GAP_MS);
  const url2 = `${base}?query.title=${q}&rows=40&select=DOI,title,issued,container-title,is-referenced-by-count,type&filter=from-pub-date:${thisYear - 4}-01-01&mailto=${encodeURIComponent(mailto)}`;
  try {
    const res = await outboundFetch(url2, { timeoutMs: 8000, headers: { "User-Agent": `GapLens/2.0 (mailto:${mailto})` } });
    if (res.ok) {
      const json = (await res.json()) as {
        message?: {
          items?: Array<{
            DOI?: string;
            title?: string[];
            issued?: { "date-parts"?: number[][] };
            "container-title"?: string[];
            "is-referenced-by-count"?: number;
          }>;
        };
      };
      payload.recent = (json.message?.items ?? [])
        .map((it) => ({
          doi: normalizeDoi(it.DOI),
          title: (it.title?.[0] ?? "").replace(/\s+/g, " ").trim(),
          year: it.issued?.["date-parts"]?.[0]?.[0] ?? null,
          venue: it["container-title"]?.[0] ?? null,
          citations: typeof it["is-referenced-by-count"] === "number" ? it["is-referenced-by-count"] : null,
        }))
        // Crossref metadata carries typos: one record in this very query was dated
        // 2150. A future year is a data error, not a publication, so drop it.
        .filter((r) => r.year === null || (r.year >= 1900 && r.year <= thisYear + 1))
        .sort((a, b) => (b.year ?? 0) - (a.year ?? 0))
        .slice(0, 20);
    } else {
      lastStatus = res.status;
      lastMessage = `Permintaan publikasi terbaru: HTTP ${res.status}`;
    }
  } catch (e) {
    lastMessage = `Permintaan publikasi terbaru gagal: ${(e as Error).message.slice(0, 120)}`;
  }

  const partial = payload.total === null && Object.keys(payload.years).length === 0;
  if (partial) {
    return {
      ok: false,
      data: null,
      state: lastStatus ? classifyHttp(lastStatus) : "error",
      httpStatus: lastStatus,
      message: lastMessage ?? "Respons Crossref tidak berisi hitungan.",
      latencyMs: Date.now() - started,
    };
  }

  await writeCache(key, "crossref", payload);
  return {
    ok: true,
    data: payload,
    state: lastMessage ? "partial" : "ok",
    httpStatus: 200,
    message: lastMessage,
    latencyMs: Date.now() - started,
  };
}

// ── OpenAlex ─────────────────────────────────────────────────────────────────
interface OpenAlexPayload {
  count: number | null;
  years: Record<string, number>;
  containers: Array<{ name: string; count: number }>;
  works: Array<{
    doi: string | null;
    title: string;
    year: number | null;
    venue: string | null;
    citations: number;
    percentile: number | null;
  }>;
  notice?: string;
}

async function fetchOpenAlex(query: string, force: boolean): Promise<FetchOutcome<OpenAlexPayload>> {
  const started = Date.now();
  const key = cacheKeyFor("openalex", query, "v5");
  if (!force) {
    const hit = await readCache<OpenAlexPayload>(key);
    if (hit) return { ok: true, data: hit, state: "ok", latencyMs: 0, cached: true };
  }

  const mailto = await contactEmail();
  const apiKey = await optionalSecret("OPENALEX_API_KEY");
  const headers: Record<string, string> = { "User-Agent": `GapLens/2.0 (mailto:${mailto})` };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
  const q = encodeURIComponent(query);
  const base = "https://api.openalex.org/works";

  const payload: OpenAlexPayload = { count: null, years: {}, containers: [], works: [] };
  let notice: string | undefined;

  // Request 1 — count + year grouping.
  try {
    const res = await outboundFetch(
      `${base}?search=${q}&group_by=publication_year&mailto=${encodeURIComponent(mailto)}`,
      { timeoutMs: 8000, headers },
    );
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      return {
        ok: false,
        data: null,
        state: classifyHttp(res.status),
        httpStatus: res.status,
        message: body.slice(0, 200) || `HTTP ${res.status}`,
        latencyMs: Date.now() - started,
      };
    }
    const json = (await res.json()) as {
      meta?: { count?: number; notice?: string };
      group_by?: Array<{ key?: string; count?: number }>;
    };
    payload.count = typeof json.meta?.count === "number" ? json.meta.count : null;
    notice = json.meta?.notice;
    const thisYear = new Date().getFullYear();
    for (const g of json.group_by ?? []) {
      const y = Number(g.key);
      if (Number.isFinite(y) && y >= 1990 && y <= thisYear && typeof g.count === "number") {
        payload.years[String(y)] = g.count;
      }
    }
  } catch (e) {
    const aborted = e instanceof Error && (e.name === "AbortError" || /abort/i.test(e.message));
    return {
      ok: false,
      data: null,
      state: aborted ? "timeout" : "error",
      message: aborted ? "Tidak ada respons dalam 8 detik." : (e as Error).message.slice(0, 200),
      latencyMs: Date.now() - started,
    };
  }

  // Request 2 — top sources (journals).
  try {
    const res = await outboundFetch(
      `${base}?search=${q}&group_by=primary_location.source.id&mailto=${encodeURIComponent(mailto)}`,
      { timeoutMs: 8000, headers },
    );
    if (res.ok) {
      const json = (await res.json()) as {
        group_by?: Array<{ key_display_name?: string; count?: number }>;
      };
      payload.containers = (json.group_by ?? [])
        .filter((g) => g.key_display_name && typeof g.count === "number")
        .map((g) => ({ name: g.key_display_name as string, count: g.count as number }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 25);
    }
  } catch {
    /* partial is fine */
  }

  // Request 3 — citation sample. Deliberately NOT sorted by cited_by_count:desc.
  // That returns the top-cited tail (measured: median 121 citations, 0% uncited,
  // P99), which describes the best papers in the field, not the field. Relevance
  // order gives a representative sample (measured: median 6, 20% uncited).
  try {
    const res = await outboundFetch(
      `${base}?search=${q}&select=id,doi,title,publication_year,cited_by_count,cited_by_percentile_year,primary_location,type&per-page=25&mailto=${encodeURIComponent(mailto)}`,
      { timeoutMs: 8000, headers },
    );
    if (res.ok) {
      const json = (await res.json()) as {
        results?: Array<{
          doi?: string | null;
          title?: string | null;
          publication_year?: number | null;
          cited_by_count?: number;
          cited_by_percentile_year?: { min?: number; max?: number } | null;
          primary_location?: { source?: { display_name?: string } | null } | null;
        }>;
      };
      payload.works = (json.results ?? []).map((w) => ({
        doi: normalizeDoi(w.doi),
        title: (w.title ?? "").replace(/\s+/g, " ").trim(),
        year: w.publication_year ?? null,
        venue: w.primary_location?.source?.display_name ?? null,
        citations: typeof w.cited_by_count === "number" ? w.cited_by_count : 0,
        percentile: w.cited_by_percentile_year?.min ?? null,
      }));
    }
  } catch {
    /* partial is fine */
  }

  if (payload.count === null && payload.works.length === 0) {
    return {
      ok: false,
      data: null,
      state: "error",
      message: "Respons OpenAlex tidak berisi hitungan maupun sampel.",
      latencyMs: Date.now() - started,
    };
  }

  payload.notice = notice;
  await writeCache(key, "openalex", payload);
  return {
    ok: true,
    data: payload,
    state: payload.works.length === 0 ? "partial" : "ok",
    httpStatus: 200,
    message: payload.works.length === 0 ? "Sampel sitasi tidak tersedia dari OpenAlex." : undefined,
    latencyMs: Date.now() - started,
  };
}

// ── Semantic Scholar ─────────────────────────────────────────────────────────
// MEASURED BEHAVIOUR (this sandbox, no API key):
//   • /paper/search and /paper/search/bulk  → 429 on every attempt. The search
//     endpoints are effectively key-only, so a key-less app that relies on them
//     reports "not configured" forever and contributes nothing.
//   • /paper/batch (POST, DOI ids)          → 200, ~0.14 s, no key needed.
//   • /paper/DOI:…                          → 200, ~0.13 s, no key needed.
//   • 429s on the batch endpoint are intermittent and IP-shared, not size-driven
//     (measured: n=10 → 429, n=15 → 200, n=20 → 429). A retry with backoff
//     cleared it on attempt 3.
//
// So the primary path is a DOI batch lookup over the DOIs Crossref and OpenAlex
// already returned. That is exactly the role the spec gives S2 — cross-checking
// counts, venue and abstract — and it works without a key. A full search (the
// only way to get S2's own `total`) is attempted only when a key exists.
export interface S2Paper {
  doi: string | null;
  title: string;
  year: number | null;
  venue: string | null;
  citations: number | null;
  abstract: string | null;
}

export interface S2Payload {
  total: number | null;
  papers: S2Paper[];
  mode: "search" | "batch";
  checked: number;
  matched: number;
}

const S2_BATCH_MAX = 20;
const S2_MAX_ATTEMPTS = 3;

function s2Headers(apiKey: string | null): Record<string, string> {
  const h: Record<string, string> = { "User-Agent": "GapLens/2.0" };
  if (apiKey) h["x-api-key"] = apiKey;
  return h;
}

/** One S2 request with retry on 429/5xx. Returns the Response or the last failure. */
async function s2Request(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<{ res: Response | null; state: SourceState; message?: string; httpStatus?: number }> {
  let lastStatus: number | undefined;
  let lastMessage: string | undefined;
  for (let attempt = 1; attempt <= S2_MAX_ATTEMPTS; attempt++) {
    try {
      const res = await outboundFetch(url, { ...init, timeoutMs });
      if (res.ok) return { res, state: "ok", httpStatus: res.status };
      lastStatus = res.status;
      const body = await res.text().catch(() => "");
      lastMessage = body.slice(0, 200) || `HTTP ${res.status}`;
      // 403/401 is a bad key — retrying cannot help.
      if (res.status === 403 || res.status === 401) {
        return {
          res: null,
          state: "forbidden",
          httpStatus: res.status,
          message:
            "Kunci API Semantic Scholar ditolak (403). Periksa nilai SEMANTIC_SCHOLAR_API_KEY di Web Admin → Secrets.",
        };
      }
      // 429 / 5xx are worth another try with backoff.
      if (attempt < S2_MAX_ATTEMPTS) {
        await sleep(attempt * 1500);
        continue;
      }
      return { res: null, state: classifyHttp(res.status), httpStatus: res.status, message: lastMessage };
    } catch (e) {
      const aborted = e instanceof Error && (e.name === "AbortError" || /abort/i.test(e.message));
      lastMessage = aborted
        ? `Tidak ada respons dalam ${Math.round(timeoutMs / 1000)} detik.`
        : (e as Error).message.slice(0, 200);
      if (attempt < S2_MAX_ATTEMPTS) {
        await sleep(attempt * 1000);
        continue;
      }
      return { res: null, state: aborted ? "timeout" : "error", message: lastMessage };
    }
  }
  return {
    res: null,
    state: lastStatus ? classifyHttp(lastStatus) : "error",
    httpStatus: lastStatus,
    message: lastMessage,
  };
}

function mapS2Paper(p: {
  title?: string | null;
  year?: number | null;
  venue?: string | null;
  citationCount?: number | null;
  abstract?: string | null;
  externalIds?: { DOI?: string } | null;
}): S2Paper {
  return {
    doi: normalizeDoi(p.externalIds?.DOI),
    title: (p.title ?? "").replace(/\s+/g, " ").trim(),
    year: p.year ?? null,
    venue: p.venue ?? null,
    citations: typeof p.citationCount === "number" ? p.citationCount : null,
    abstract: p.abstract ? p.abstract.replace(/\s+/g, " ").trim() : null,
  };
}

export async function fetchSemanticScholar(
  query: string,
  dois: string[],
  force: boolean,
): Promise<FetchOutcome<S2Payload>> {
  const started = Date.now();
  const apiKey = await optionalSecret("SEMANTIC_SCHOLAR_API_KEY");

  // Cache key includes the DOI set: the batch answer depends on which papers we
  // asked about, not only on the query text.
  const key = cacheKeyFor(
    "semanticscholar",
    query,
    `v6|${apiKey ? "key" : "nokey"}|${dois.slice(0, S2_BATCH_MAX).join(",")}`,
  );
  if (!force) {
    const hit = await readCache<S2Payload>(key);
    if (hit) return { ok: true, data: hit, state: "ok", latencyMs: 0, cached: true };
  }

  const headers = s2Headers(apiKey);
  const papers: S2Paper[] = [];
  let total: number | null = null;
  let mode: "search" | "batch" = "batch";
  let checked = 0;
  let matched = 0;
  let partialMessage: string | undefined;

  // ── Path A: full search — only with a key, because it 429s without one. ──
  if (apiKey) {
    const url = `https://api.semanticscholar.org/graph/v1/paper/search?query=${encodeURIComponent(query)}&limit=20&fields=title,year,venue,citationCount,abstract,externalIds`;
    const out = await s2Request(url, { headers }, 10_000);
    if (out.res) {
      try {
        const json = (await out.res.json()) as {
          total?: number;
          data?: Array<Parameters<typeof mapS2Paper>[0]>;
        };
        total = typeof json.total === "number" ? json.total : null;
        for (const p of json.data ?? []) papers.push(mapS2Paper(p));
        mode = "search";
      } catch {
        partialMessage = "Respons pencarian Semantic Scholar tidak dapat dibaca.";
      }
    } else if (out.state === "forbidden") {
      return {
        ok: false,
        data: null,
        state: "forbidden",
        httpStatus: out.httpStatus,
        message: out.message,
        latencyMs: Date.now() - started,
      };
    } else {
      // Search failed even with a key — fall through to the batch path rather
      // than losing the source entirely.
      partialMessage = `Pencarian penuh gagal (${out.state}); memakai pencocokan DOI.`;
    }
  }

  // ── Path B: DOI batch lookup — works without a key. ──
  const uniqueDois = [...new Set(dois.filter(Boolean))].slice(0, S2_BATCH_MAX);
  if (uniqueDois.length > 0) {
    checked = uniqueDois.length;
    const url =
      "https://api.semanticscholar.org/graph/v1/paper/batch?fields=title,year,venue,citationCount,abstract,externalIds";
    const out = await s2Request(
      url,
      {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ ids: uniqueDois.map((d) => `DOI:${d}`) }),
      },
      12_000,
    );
    if (out.res) {
      try {
        const json = (await out.res.json()) as Array<Parameters<typeof mapS2Paper>[0] | null>;
        for (const entry of json) {
          if (!entry) continue; // DOI unknown to S2 — a real answer, not an error
          const p = mapS2Paper(entry);
          if (!p.title) continue;
          matched++;
          papers.push(p);
        }
      } catch {
        partialMessage = "Respons batch Semantic Scholar tidak dapat dibaca.";
      }
    } else if (out.state === "forbidden") {
      return {
        ok: false,
        data: null,
        state: "forbidden",
        httpStatus: out.httpStatus,
        message: out.message,
        latencyMs: Date.now() - started,
      };
    } else {
      // Batch failed. If the search path already gave us papers, keep them.
      if (papers.length === 0) {
        return {
          ok: false,
          data: null,
          state: out.state,
          httpStatus: out.httpStatus,
          message:
            out.state === "rate_limited"
              ? "Semantic Scholar membalas 429 setelah 3 percobaan (kuota IP bersama). Sumber ini dikeluarkan dari laporan."
              : out.message,
          latencyMs: Date.now() - started,
        };
      }
      partialMessage = `Pencocokan DOI gagal (${out.state}); hanya hasil pencarian yang dipakai.`;
    }
  }

  if (papers.length === 0) {
    return {
      ok: false,
      data: null,
      state: "partial",
      message:
        uniqueDois.length === 0
          ? "Tidak ada DOI dari Crossref/OpenAlex untuk dicocokkan, dan pencarian penuh butuh kunci API."
          : "Semantic Scholar tidak mengenali satu pun DOI yang dikirim.",
      latencyMs: Date.now() - started,
    };
  }

  const payload: S2Payload = { total, papers, mode, checked, matched };
  await writeCache(key, "semanticscholar", payload);
  return {
    ok: true,
    data: payload,
    state: partialMessage ? "partial" : "ok",
    httpStatus: 200,
    message: partialMessage,
    latencyMs: Date.now() - started,
  };
}

// ── merge ────────────────────────────────────────────────────────────────────
function buildTrend(
  cr: CrossrefPayload | null,
  oa: OpenAlexPayload | null,
  thisYear: number,
): TrendPoint[] {
  const start = thisYear - 9;
  const points: TrendPoint[] = [];
  for (let y = start; y <= thisYear; y++) {
    const c = cr?.years[String(y)] ?? null;
    const o = oa?.years[String(y)] ?? null;
    const vals = [c, o].filter((v): v is number => typeof v === "number");
    points.push({
      year: y,
      crossref: c,
      openalex: o,
      median: vals.length >= 2 ? Math.round(median(vals)) : null,
    });
  }
  return points;
}

function buildGrowth(
  cr: CrossrefPayload | null,
  oa: OpenAlexPayload | null,
  thisYear: number,
): Bibliometrics["growth5y"] {
  const per: Partial<Record<SourceName, number | null>> = {};
  const calc = (years: Record<string, number> | undefined): number | null => {
    if (!years) return null;
    const now = years[String(thisYear)];
    const then = years[String(thisYear - 5)];
    // A base of a handful of papers makes the ratio explode (measured: +2645%
    // from a base of 2). Below 50 papers the growth rate is noise, so report none.
    if (!now || !then || then < 50) return null;
    const g = (now - then) / then;
    return Math.max(-0.9, Math.min(3, g));
  };
  if (cr) per.crossref = calc(cr.years);
  if (oa) per.openalex = calc(oa.years);
  const vals = Object.values(per).filter((v): v is number => typeof v === "number");
  return { median: vals.length ? median(vals) : null, perSource: per };
}

function buildJournals(
  cr: CrossrefPayload | null,
  oa: OpenAlexPayload | null,
): JournalRow[] {
  const map = new Map<string, JournalRow>();
  const add = (name: string, count: number, source: SourceName) => {
    const key = normalizeVenue(name);
    if (!key) return;
    const existing = map.get(key);
    if (existing) {
      // Highest count wins — never summed (indices overlap).
      if (count > existing.count) {
        existing.count = count;
        existing.name = name;
      }
      if (!existing.sources.includes(source)) existing.sources.push(source);
    } else {
      map.set(key, { name, count, sources: [source] });
    }
  };
  for (const c of cr?.containers ?? []) add(c.name, c.count, "crossref");
  for (const c of oa?.containers ?? []) add(c.name, c.count, "openalex");
  return [...map.values()].sort((a, b) => b.count - a.count).slice(0, 5);
}

function buildRecent(
  cr: CrossrefPayload | null,
  oa: OpenAlexPayload | null,
  s2: S2Payload | null,
): RecentRow[] {
  const map = new Map<string, RecentRow>();
  const keyOf = (doi: string | null, title: string, year: number | null) =>
    doi ? `doi:${doi}` : `t:${normalizeVenue(title)}|${year ?? ""}`;

  // OpenAlex first: richest metadata + citations.
  for (const w of oa?.works ?? []) {
    if (!w.title) continue;
    const k = keyOf(w.doi, w.title, w.year);
    map.set(k, {
      doi: w.doi,
      title: w.title,
      year: w.year,
      venue: w.venue,
      citations: w.citations,
      sources: ["openalex"],
    });
  }
  for (const r of cr?.recent ?? []) {
    if (!r.title) continue;
    const k = keyOf(r.doi, r.title, r.year);
    const existing = map.get(k);
    if (existing) {
      if (!existing.sources.includes("crossref")) existing.sources.push("crossref");
      existing.venue ??= r.venue;
      existing.year ??= r.year;
      existing.citations ??= r.citations;
    } else {
      map.set(k, { ...r, sources: ["crossref"] });
    }
  }
  for (const p of s2?.papers ?? []) {
    if (!p.title) continue;
    const k = keyOf(p.doi, p.title, p.year);
    const existing = map.get(k);
    if (existing) {
      if (!existing.sources.includes("semanticscholar")) existing.sources.push("semanticscholar");
      // S2 fills gaps only. Its citation count is kept SEPARATELY as a
      // cross-check — OpenAlex stays the citation source of record.
      existing.venue ??= p.venue;
      existing.year ??= p.year;
      existing.abstract ??= p.abstract;
      existing.s2Citations = p.citations;
    } else {
      map.set(k, {
        doi: p.doi,
        title: p.title,
        year: p.year,
        venue: p.venue,
        citations: p.citations,
        sources: ["semanticscholar"],
        abstract: p.abstract,
        s2Citations: p.citations,
      });
    }
  }

  return [...map.values()]
    .sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || (b.citations ?? 0) - (a.citations ?? 0))
    .slice(0, 8);
}

/**
 * Semantic Scholar's cross-check of the OpenAlex citation sample.
 *
 * It answers one question: "does a second index recognise these same papers, and
 * does it roughly agree on how cited they are?" It never replaces OpenAlex's
 * numbers and never feeds the score — a disagreement is reported, not averaged.
 */
export function buildCrossCheck(oa: OpenAlexPayload | null, s2: S2Payload | null, s2Status: SourceStatus): CrossCheck {
  if (!s2 || s2.papers.length === 0) {
    return {
      available: false,
      checked: s2?.checked ?? 0,
      matched: 0,
      agreementPct: null,
      abstracts: 0,
      note:
        s2Status.state === "forbidden"
          ? "Semantic Scholar menolak kunci API, jadi konfirmasi silang tidak dijalankan."
          : s2Status.state === "rate_limited"
            ? "Semantic Scholar membalas 429 setelah 3 percobaan, jadi konfirmasi silang tidak dijalankan."
            : s2Status.state === "timeout"
              ? "Semantic Scholar tidak menjawab dalam batas waktu, jadi konfirmasi silang tidak dijalankan."
              : (s2Status.message ?? "Semantic Scholar tidak mengembalikan data untuk dicocokkan."),
    };
  }

  const oaByDoi = new Map<string, number>();
  for (const w of oa?.works ?? []) {
    if (w.doi) oaByDoi.set(w.doi, w.citations);
  }

  let compared = 0;
  let agree = 0;
  for (const p of s2.papers) {
    if (!p.doi || p.citations === null) continue;
    const oaCites = oaByDoi.get(p.doi);
    if (typeof oaCites !== "number") continue;
    compared++;
    // Within 20% (or both under 5 citations, where a ratio is meaningless).
    const close = oaCites < 5 && p.citations < 5 ? true : Math.abs(p.citations - oaCites) / Math.max(oaCites, 1) <= 0.2;
    if (close) agree++;
  }

  const abstracts = s2.papers.filter((p) => p.abstract).length;
  const agreementPct = compared > 0 ? Math.round((agree / compared) * 100) : null;

  const note =
    compared === 0
      ? `Semantic Scholar mengenali ${s2.matched} dari ${s2.checked} DOI, tetapi tidak ada DOI yang sama dengan sampel sitasi OpenAlex — jadi angka sitasi tidak bisa dibandingkan.`
      : `Semantic Scholar mengenali ${s2.matched} dari ${s2.checked} DOI yang dikirim. Dari ${compared} paper yang sama-sama dikenal kedua sumber, ${agree} (${agreementPct}%) angka sitasinya berbeda ≤20% dari OpenAlex.`;

  return {
    available: true,
    checked: s2.checked,
    matched: s2.matched,
    agreementPct,
    abstracts,
    note,
  };
}

function buildCitations(oa: OpenAlexPayload | null, oaStatus: SourceStatus): CitationBlock {
  if (!oa || oa.works.length === 0) {
    return {
      available: false,
      medianCitations: null,
      pctUncited: null,
      topCited: null,
      percentile: null,
      sampleSize: 0,
      reason:
        oaStatus.state === "ok" || oaStatus.state === "partial"
          ? "OpenAlex tidak mengembalikan sampel publikasi, sehingga data sitasi tidak tersedia."
          : `OpenAlex ${oaStatus.state === "not_configured" ? "belum dikonfigurasi" : "gagal"} — data sitasi hanya berasal dari OpenAlex, jadi blok ini tidak diisi dari sumber lain.`,
    };
  }
  const cites = oa.works.map((w) => w.citations);
  const uncited = cites.filter((c) => c === 0).length;
  const top = [...oa.works].sort((a, b) => b.citations - a.citations)[0];
  const percentiles = oa.works.map((w) => w.percentile).filter((p): p is number => typeof p === "number");
  return {
    available: true,
    medianCitations: Math.round(median(cites)),
    pctUncited: Math.round((uncited / cites.length) * 100),
    topCited: top ? { title: top.title, doi: top.doi, citations: top.citations } : null,
    percentile: percentiles.length ? Math.round(median(percentiles)) : null,
    sampleSize: cites.length,
  };
}

// ── public entry ─────────────────────────────────────────────────────────────
export interface BibliometricOptions {
  force?: boolean;
}

export async function collectBibliometrics(
  query: string,
  opts: BibliometricOptions = {},
): Promise<Bibliometrics> {
  const started = Date.now();
  const force = opts.force ?? false;
  const thisYear = new Date().getFullYear();

  // Crossref is serial with its own gap; OpenAlex runs alongside it.
  const crossrefPromise = fetchCrossref(query, force);
  const openalexPromise = fetchOpenAlex(query, force);

  const budget = new Promise<null>((resolve) => setTimeout(() => resolve(null), TOTAL_BUDGET_MS));

  const [crOut, oaOut] = await Promise.all([
    Promise.race([crossrefPromise, budget]),
    Promise.race([openalexPromise, budget]),
  ]);

  const timedOut = (): FetchOutcome<never> => ({
    ok: false,
    data: null,
    state: "timeout",
    latencyMs: Date.now() - started,
    message: "Melewati anggaran waktu untuk blok bibliometrik.",
  });

  const cr = (crOut ?? timedOut()) as FetchOutcome<CrossrefPayload>;
  const oa = (oaOut ?? timedOut()) as FetchOutcome<OpenAlexPayload>;

  // Semantic Scholar runs SECOND, on purpose: its job is to cross-check the DOIs
  // Crossref and OpenAlex just returned, so it needs their answers first. This is
  // also why it can work without an API key — the batch endpoint takes DOIs.
  const doisForS2 = [
    ...(oa.data?.works ?? []).map((w) => w.doi),
    ...(cr.data?.recent ?? []).map((r) => r.doi),
  ].filter((d): d is string => typeof d === "string" && d.length > 0);

  const s2Budget = new Promise<null>((resolve) => setTimeout(() => resolve(null), S2_BUDGET_MS));
  const s2Out = await Promise.race([fetchSemanticScholar(query, doisForS2, force), s2Budget]);
  const s2 = (s2Out ?? {
    ok: false,
    data: null,
    state: "timeout" as SourceState,
    latencyMs: Date.now() - started,
    message: "Semantic Scholar melewati anggaran waktunya sendiri.",
  }) as FetchOutcome<S2Payload>;

  const status: SourceStatus[] = [
    { source: "crossref", state: cr.state, httpStatus: cr.httpStatus, latencyMs: cr.latencyMs, message: cr.message, cached: cr.cached },
    { source: "openalex", state: oa.state, httpStatus: oa.httpStatus, latencyMs: oa.latencyMs, message: oa.message, cached: oa.cached },
    { source: "semanticscholar", state: s2.state, httpStatus: s2.httpStatus, latencyMs: s2.latencyMs, message: s2.message, cached: s2.cached },
  ];

  const sourcesUsed: SourceName[] = [];
  if (cr.ok) sourcesUsed.push("crossref");
  if (oa.ok) sourcesUsed.push("openalex");
  if (s2.ok) sourcesUsed.push("semanticscholar");

  const counts = {
    crossref: cr.data?.total ?? null,
    openalex: oa.data?.count ?? null,
    // In DOI-batch mode S2 returns no corpus total — only per-paper records. We
    // report null rather than inventing a number from the sample size.
    semanticscholar: s2.data?.total ?? null,
  };
  const countVals = Object.values(counts).filter((c): c is number => typeof c === "number" && c > 0);
  // A min–max range is only meaningful when the sources are measuring roughly the
  // same thing. Measured, Crossref's relevance estimate can be ~800× OpenAlex's
  // count for the same title, and a "range" spanning that gap tells the reader
  // nothing. Above a 20× spread we report no range and say why instead.
  const spread = countVals.length > 1 ? Math.max(...countVals) / Math.min(...countVals) : 1;
  const countRange = countVals.length > 1 && spread <= 20 ? { min: Math.min(...countVals), max: Math.max(...countVals) } : null;

  const crossCheck = buildCrossCheck(oa.data, s2.data, status[2]);

  const notes: string[] = [];
  if (countVals.length > 1) {
    notes.push(
      "Hitungan tiap sumber ditampilkan terpisah dan TIDAK dijumlahkan — ketiga indeks saling tumpang tindih, sehingga penjumlahan menghasilkan angka yang tidak berarti.",
    );
  }
  if (countVals.length > 1 && spread > 20) {
    notes.push(
      `Sebaran antar sumber sangat lebar (${Math.round(spread)}×). Crossref memberi estimasi relevansi yang jauh lebih longgar daripada hitungan OpenAlex, jadi tidak ada kisaran gabungan yang ditampilkan — bandingkan angkanya sebagai besaran terpisah, bukan sebagai satu ukuran.`,
    );
  }
  if (s2.data?.mode === "batch") {
    notes.push(
      `Semantic Scholar dipakai dalam mode pencocokan DOI: ${s2.data.matched} dari ${s2.data.checked} DOI dikenali. Mode ini tidak memberi total korpus, jadi kolom hitungnya kosong — perannya konfirmasi silang, bukan hitungan ketiga.`,
    );
  }
  if (s2.state === "partial" && s2.message) {
    notes.push(`Semantic Scholar parsial: ${s2.message}`);
  }
  if (oa.data?.notice) {
    notes.push(
      "OpenAlex berjalan tanpa kunci API: kuota harian dibagi dengan semua pemakai di IP server yang sama. Pasang OPENALEX_API_KEY untuk kuota sendiri.",
    );
  }
  if (s2.state === "rate_limited") {
    notes.push("Semantic Scholar membalas 429 setelah 3 percobaan (kuota IP bersama). Sumber ini dikeluarkan dari laporan.");
  }
  if (s2.state === "forbidden") {
    notes.push("Semantic Scholar menolak kunci API (403). Periksa nilai SEMANTIC_SCHOLAR_API_KEY.");
  }
  if (s2.state === "timeout") {
    notes.push("Semantic Scholar tidak menjawab dalam batas waktu. Sumber ini dikeluarkan dari laporan.");
  }
  if (cr.state === "rate_limited") {
    notes.push("Crossref membalas 429. Sumber ini dikeluarkan dari laporan.");
  }

  const scoreBasis: Bibliometrics["scoreBasis"] = sourcesUsed.length >= 2 ? "full" : "heuristic-only";

  return {
    query,
    fetchedAt: new Date().toISOString(),
    counts,
    countRange,
    trend: buildTrend(cr.data, oa.data, thisYear),
    growth5y: buildGrowth(cr.data, oa.data, thisYear),
    journals: buildJournals(cr.data, oa.data),
    recent: buildRecent(cr.data, oa.data, s2.data),
    citations: buildCitations(oa.data, status[1]),
    crossCheck,
    status,
    sourcesUsed,
    scoreBasis,
    notes,
  };
}
