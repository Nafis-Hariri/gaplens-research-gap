// DOI normalisation — pure, dependency-free, so it can be unit-tested without
// pulling in the database or env modules.

export function normalizeDoi(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let d = raw.trim().toLowerCase();
  d = d.replace(/^https?:\/\/(dx\.)?doi\.org\//, "").replace(/^doi:\s*/, "");
  d = d.replace(/[.,;)\]]+$/, "");
  return d.length > 3 ? d : null;
}

/** Lowercase, strip punctuation and a leading "the" — used to union venue names. */
export function normalizeVenue(name: string): string {
  return name
    .toLowerCase()
    .replace(/^the\s+/, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}
