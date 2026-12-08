import { beforeEach, describe, expect, it, vi } from "vitest";

// ── Mocks ────────────────────────────────────────────────────────────────────
// The S2 path is the only thing under test here, so the DB (cache), env and the
// outbound HTTP wrapper are all stubbed. Nothing in this file touches the network.
const outboundFetch = vi.fn();

vi.mock("../_core/fetch", () => ({ outboundFetch: (...a: unknown[]) => outboundFetch(...a) }));

vi.mock("../_core/db", () => ({
  db: {
    select: () => ({ from: () => ({ where: () => ({ limit: async () => [] }) }) }),
    insert: () => ({ values: () => ({ onConflictDoUpdate: async () => undefined }) }),
  },
}));

vi.mock("../../drizzle/schema", () => ({ sourceCache: {} }));

vi.mock("../_core/env", () => ({
  env: {
    config: (_k: string, d: string) => d,
    // No key by default — that is the state the app actually runs in.
    secret: () => "",
  },
}));

const { fetchSemanticScholar, buildCrossCheck } = await import("./bibliometrics");

// ── Helpers ──────────────────────────────────────────────────────────────────
function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}

const DOIS = ["10.1/a", "10.1/b", "10.1/c"];

const S2_OK_BODY = [
  {
    title: "Paper A",
    year: 2021,
    venue: "Journal of Testing",
    citationCount: 12,
    abstract: "An abstract for paper A.",
    externalIds: { DOI: "10.1/a" },
  },
  {
    title: "Paper B",
    year: 2022,
    venue: "Journal of Testing",
    citationCount: 3,
    abstract: null,
    externalIds: { DOI: "10.1/b" },
  },
  null, // DOI unknown to S2 — a real answer, not an error
];

beforeEach(() => {
  outboundFetch.mockReset();
});

// ── Tests ────────────────────────────────────────────────────────────────────
describe("fetchSemanticScholar — DOI batch path", () => {
  it("returns papers with venue and abstract, and counts matched DOIs", async () => {
    outboundFetch.mockResolvedValueOnce(jsonResponse(S2_OK_BODY));

    const out = await fetchSemanticScholar("gamification", DOIS, true);

    expect(out.ok).toBe(true);
    expect(out.state).toBe("ok");
    expect(out.data?.mode).toBe("batch");
    expect(out.data?.checked).toBe(3);
    // The null entry is skipped, so 2 of 3 DOIs were recognised.
    expect(out.data?.matched).toBe(2);
    expect(out.data?.papers).toHaveLength(2);
    expect(out.data?.papers[0].venue).toBe("Journal of Testing");
    expect(out.data?.papers[0].abstract).toBe("An abstract for paper A.");
    expect(out.data?.papers[1].abstract).toBeNull();
    // Batch mode has no corpus total — it must stay null, never be invented.
    expect(out.data?.total).toBeNull();
  });

  it("sends a POST to the batch endpoint with DOI: prefixed ids", async () => {
    outboundFetch.mockResolvedValueOnce(jsonResponse(S2_OK_BODY));
    await fetchSemanticScholar("q", DOIS, true);

    const [url, init] = outboundFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/graph/v1/paper/batch");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      ids: ["DOI:10.1/a", "DOI:10.1/b", "DOI:10.1/c"],
    });
  });

  it("retries a 429 and succeeds on a later attempt", async () => {
    outboundFetch
      .mockResolvedValueOnce(jsonResponse({ message: "Too Many Requests" }, 429))
      .mockResolvedValueOnce(jsonResponse(S2_OK_BODY));

    const out = await fetchSemanticScholar("q", DOIS, true);

    expect(out.ok).toBe(true);
    expect(out.state).toBe("ok");
    expect(outboundFetch).toHaveBeenCalledTimes(2);
  });

  it("reports rate_limited after every attempt is 429", async () => {
    outboundFetch.mockResolvedValue(jsonResponse({ message: "Too Many Requests" }, 429));

    const out = await fetchSemanticScholar("q", DOIS, true);

    expect(out.ok).toBe(false);
    expect(out.state).toBe("rate_limited");
    expect(out.httpStatus).toBe(429);
    expect(outboundFetch).toHaveBeenCalledTimes(3); // 3 attempts, then give up
  });

  it("reports forbidden on 403 without retrying", async () => {
    outboundFetch.mockResolvedValueOnce(jsonResponse({ message: "Forbidden" }, 403));

    const out = await fetchSemanticScholar("q", DOIS, true);

    expect(out.ok).toBe(false);
    expect(out.state).toBe("forbidden");
    expect(out.httpStatus).toBe(403);
    // A bad key cannot be fixed by retrying.
    expect(outboundFetch).toHaveBeenCalledTimes(1);
  });

  it("reports timeout when the request aborts", async () => {
    const abort = new Error("The operation was aborted");
    abort.name = "AbortError";
    outboundFetch.mockRejectedValue(abort);

    const out = await fetchSemanticScholar("q", DOIS, true);

    expect(out.ok).toBe(false);
    expect(out.state).toBe("timeout");
  });

  it("is not ok when there are no DOIs to check", async () => {
    const out = await fetchSemanticScholar("q", [], true);

    expect(out.ok).toBe(false);
    expect(out.state).not.toBe("ok");
    expect(outboundFetch).not.toHaveBeenCalled();
  });

  it("is not ok when S2 recognises none of the DOIs", async () => {
    outboundFetch.mockResolvedValueOnce(jsonResponse([null, null, null]));

    const out = await fetchSemanticScholar("q", DOIS, true);

    expect(out.ok).toBe(false);
    expect(out.state).not.toBe("ok");
  });
});

describe("buildCrossCheck", () => {
  const oa = {
    count: 100,
    years: {},
    containers: [],
    works: [
      { doi: "10.1/a", title: "Paper A", year: 2021, venue: "J", citations: 12, percentile: 80 },
      { doi: "10.1/b", title: "Paper B", year: 2022, venue: "J", citations: 3, percentile: 50 },
    ],
  };

  const s2 = {
    total: null,
    mode: "batch" as const,
    checked: 3,
    matched: 2,
    papers: [
      { doi: "10.1/a", title: "Paper A", year: 2021, venue: "J", citations: 12, abstract: "x" },
      { doi: "10.1/b", title: "Paper B", year: 2022, venue: "J", citations: 3, abstract: null },
    ],
  };

  const okStatus = { source: "semanticscholar" as const, state: "ok" as const, latencyMs: 100 };

  it("counts matches, agreement and abstracts without touching OpenAlex's numbers", () => {
    const cc = buildCrossCheck(oa, s2, okStatus);

    expect(cc.available).toBe(true);
    expect(cc.checked).toBe(3);
    expect(cc.matched).toBe(2);
    expect(cc.agreementPct).toBe(100); // both within 20%
    expect(cc.abstracts).toBe(1);
    // OpenAlex's citation figures are untouched by the cross-check.
    expect(oa.works[0].citations).toBe(12);
  });

  it("reports a disagreement rather than averaging it away", () => {
    const disagreeing = {
      ...s2,
      papers: [
        { ...s2.papers[0], citations: 100 }, // 12 vs 100 — far apart
        s2.papers[1],
      ],
    };
    const cc = buildCrossCheck(oa, disagreeing, okStatus);

    expect(cc.agreementPct).toBe(50);
    expect(cc.note).toContain("50%");
  });

  it("is unavailable with a reason when S2 returned nothing", () => {
    const cc = buildCrossCheck(oa, null, {
      source: "semanticscholar",
      state: "rate_limited",
      latencyMs: 0,
      httpStatus: 429,
    });

    expect(cc.available).toBe(false);
    expect(cc.note).toContain("429");
  });
});
