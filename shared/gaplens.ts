// Shared types + constants for GapLens (client & server).

export const FIELDS = [
  "Pendidikan",
  "Kesehatan & Kedokteran",
  "Bisnis & Manajemen",
  "Teknologi Informasi & Ilmu Komputer",
  "Teknik",
  "Pertanian & Pangan",
  "Lingkungan",
  "Sosial & Psikologi",
  "Hukum & Kebijakan",
  "Ekonomi & Keuangan",
] as const;
export type Field = (typeof FIELDS)[number];

export const RESEARCH_TYPES = [
  { id: "skripsi", label: "Skripsi (S1)" },
  { id: "tesis", label: "Tesis (S2)" },
  { id: "disertasi", label: "Disertasi (S3)" },
  { id: "artikel-jurnal", label: "Artikel Jurnal" },
] as const;
export type ResearchType = (typeof RESEARCH_TYPES)[number]["id"];

export const GAP_TYPES = [
  {
    id: "population",
    label: "Population Gap",
    short: "Populasi",
    description:
      "Kelompok yang belum pernah atau jarang diteliti: subjek, lokasi, atau konteks yang berbeda dari studi sebelumnya.",
  },
  {
    id: "empirical",
    label: "Empirical Gap",
    short: "Empiris",
    description:
      "Klaim yang belum diuji dengan data, atau bukti yang masih tipis dan belum direplikasi.",
  },
  {
    id: "methodological",
    label: "Methodological Gap",
    short: "Metodologis",
    description:
      "Desain, instrumen, atau teknik analisis yang belum dipakai pada topik ini, misalnya longitudinal, mixed method, atau eksperimen.",
  },
  {
    id: "knowledge",
    label: "Knowledge Gap",
    short: "Pengetahuan",
    description:
      "Hubungan antar-variabel yang belum dijelaskan, atau hasil yang belum diketahui sama sekali.",
  },
  {
    id: "theoretical",
    label: "Theoretical Gap",
    short: "Teoretis",
    description:
      "Teori yang belum diterapkan atau belum mampu menjelaskan fenomena; mekanisme mediasi/moderasi belum diuji.",
  },
  {
    id: "evidence",
    label: "Evidence Gap",
    short: "Bukti",
    description:
      "Temuan yang saling bertentangan antar-studi, sehingga perlu sintesis atau pengujian ulang.",
  },
  {
    id: "practical",
    label: "Practical–Knowledge Conflict",
    short: "Praktik",
    description:
      "Praktik di lapangan berbeda dari temuan akademik: kebijakan atau prosedur berjalan tanpa dasar bukti.",
  },
] as const;
export type GapId = (typeof GAP_TYPES)[number]["id"];

export type SourceName = "crossref" | "openalex" | "semanticscholar";

export type SourceState =
  | "ok"
  | "partial"
  | "timeout"
  | "rate_limited"
  | "forbidden"
  | "error"
  | "not_configured";

export interface SourceStatus {
  source: SourceName;
  state: SourceState;
  httpStatus?: number;
  latencyMs: number;
  message?: string;
  cached?: boolean;
}

export interface PicosComponent {
  key: "population" | "intervention" | "comparison" | "outcome" | "design";
  label: string;
  value: string | null;
  detected: boolean;
  hint: string;
}

export interface GapDriver {
  label: string;
  points: number;
}

export interface GapScore {
  id: GapId;
  label: string;
  short: string;
  score: number;
  drivers: GapDriver[];
  basis: string;
  howToClose: string;
}

export interface ResearchQuestion {
  question: string;
  gapId: GapId;
  gapLabel: string;
}

export interface NoveltyAngle {
  title: string;
  detail: string;
}

export interface SearchString {
  label: string;
  query: string;
  note: string;
}

export interface MethodPlan {
  design: string;
  approach: string;
  sampling: string;
  sampleSize: string;
  instruments: string;
  analysis: string;
}

export interface RiskItem {
  risk: string;
  mitigation: string;
}

export interface AnalysisResult {
  picos: PicosComponent[];
  gaps: GapScore[];
  questions: ResearchQuestion[];
  noveltyAngles: NoveltyAngle[];
  searchStrings: SearchString[];
  methods: MethodPlan;
  risks: RiskItem[];
  keywords: string[];
  verdictSentences: string[];
  detected: {
    population: string | null;
    intervention: string | null;
    outcome: string | null;
    design: string | null;
    hasComparison: boolean;
    hasTheory: boolean;
    hasContext: boolean;
    hasRelation: boolean;
  };
}

export interface TrendPoint {
  year: number;
  crossref: number | null;
  openalex: number | null;
  median: number | null;
}

export interface JournalRow {
  name: string;
  count: number;
  sources: SourceName[];
}

export interface RecentRow {
  doi: string | null;
  title: string;
  year: number | null;
  venue: string | null;
  citations: number | null;
  sources: SourceName[];
  /** Abstract text, when Semantic Scholar returned one for this DOI. */
  abstract?: string | null;
  /** Semantic Scholar's own citation count for the same DOI (cross-check only). */
  s2Citations?: number | null;
}

/**
 * Semantic Scholar's cross-check of the OpenAlex citation sample. It never
 * replaces OpenAlex's numbers — it only says how many of the same DOIs S2 could
 * confirm, and how closely its citation counts agree.
 */
export interface CrossCheck {
  available: boolean;
  /** DOIs we asked Semantic Scholar about. */
  checked: number;
  /** DOIs Semantic Scholar actually knew. */
  matched: number;
  /** Share of matched papers whose citation count is within 20% of OpenAlex's. */
  agreementPct: number | null;
  /** How many of the matched papers came back with an abstract. */
  abstracts: number;
  note: string;
}

export interface CitationBlock {
  available: boolean;
  medianCitations: number | null;
  pctUncited: number | null;
  topCited: { title: string; doi: string | null; citations: number } | null;
  percentile: number | null;
  sampleSize: number;
  reason?: string;
}

export interface Bibliometrics {
  query: string;
  fetchedAt: string;
  counts: { crossref: number | null; openalex: number | null; semanticscholar: number | null };
  countRange: { min: number; max: number } | null;
  trend: TrendPoint[];
  growth5y: { median: number | null; perSource: Partial<Record<SourceName, number | null>> } | null;
  journals: JournalRow[];
  recent: RecentRow[];
  citations: CitationBlock;
  crossCheck: CrossCheck;
  status: SourceStatus[];
  sourcesUsed: SourceName[];
  scoreBasis: "full" | "heuristic-only";
  notes: string[];
}

export const SOURCE_LABEL: Record<SourceName, string> = {
  crossref: "Crossref",
  openalex: "OpenAlex",
  semanticscholar: "Semantic Scholar",
};

export const SOURCE_COLOR: Record<SourceName, string> = {
  crossref: "#4F35E8",
  openalex: "#12A594",
  semanticscholar: "#C77D0A",
};

export const VERDICT_LABEL: Record<string, string> = {
  lemah: "Peluang lemah",
  cukup: "Peluang cukup",
  kuat: "Peluang kuat",
  "sangat-kuat": "Peluang sangat kuat",
};

export function verdictFor(score: number): "lemah" | "cukup" | "kuat" | "sangat-kuat" {
  if (score >= 80) return "sangat-kuat";
  if (score >= 60) return "kuat";
  if (score >= 40) return "cukup";
  return "lemah";
}

export function formatCount(n: number | null | undefined): string {
  if (n === null || n === undefined) return "—";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(".", ",")} jt`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(".", ",")} rb`;
  return String(n);
}
