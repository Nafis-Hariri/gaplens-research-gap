// ─────────────────────────────────────────────────────────────────────────────
// GapLens heuristic engine (v2.0.0)
//
// This is a LEXICON + STRUCTURE heuristic built on Miles (2017)'s seven-gap
// taxonomy. It is NOT a systematic review and the UI says so on every report.
// It never invents a number: bibliometric signals are passed in as `null` when
// no source answered, and the engine then scores on title structure alone.
// ─────────────────────────────────────────────────────────────────────────────
import {
  GAP_TYPES,
  type AnalysisResult,
  type Bibliometrics,
  type GapDriver,
  type GapId,
  type GapScore,
  type MethodPlan,
  type NoveltyAngle,
  type PicosComponent,
  type ResearchQuestion,
  type ResearchType,
  type RiskItem,
  type SearchString,
  verdictFor,
} from "../../shared/gaplens";

export const ENGINE_VERSION = "2.0.0";

const STOPWORDS = new Set(
  `dan atau yang untuk pada dari dengan dalam terhadap oleh sebagai serta antara
  adalah ialah akan dapat tidak bukan juga telah sudah masih bagi secara melalui
  suatu sebuah para setiap semua beberapa berbagai hal ini itu di ke se per
  the and for with from into onto about between among that this these those
  study studies research analysis effect effects role impact influence case
  using based toward towards among during under over a an of in on to at by as
  is are was were be been being its their our we you they it he she not no
  new approach review systematic literature empirical evidence
  pengaruh hubungan dampak efek kontribusi determinan faktor mediasi moderasi
  peran dibandingkan komparasi perbandingan versus lebih baik
  effect impact influence relationship determinants mediating moderating
  comparison compared comparative between role`
    .split(/\s+/)
    .filter(Boolean),
);

const LEX = {
  population: [
    "siswa", "siswi", "mahasiswa", "mahasiswi", "guru", "dosen", "karyawan", "pegawai",
    "pekerja", "buruh", "pasien", "perawat", "dokter", "bidan", "tenaga kesehatan",
    "ibu", "ibu hamil", "anak", "balita", "remaja", "lansia", "petani", "nelayan",
    "umkm", "pelaku usaha", "wirausaha", "konsumen", "pelanggan", "pengguna", "user",
    "masyarakat", "komunitas", "organisasi", "perusahaan", "startup", "asn", "pns",
    "santri", "atlet", "penyandang disabilitas", "keluarga", "wanita", "perempuan",
    "pria", "generasi", "milenial", "gen z", "manajer", "pemilik", "investor",
    "wajib pajak", "nasabah", "guru sekolah dasar", "siswa sma", "siswa smk",
    "siswa sekolah dasar", "mahasiswa kedokteran", "pekerja migran", "tki",
    "penyuluh", "kader", "aparat", "polisi", "tentara", "narapidana", "difabel",
    "orang tua", "wali murid", "peserta didik", "pemuda", "karang taruna",
    "students", "teachers", "employees", "workers", "patients", "nurses",
    "consumers", "customers", "users", "managers", "farmers", "smes", "sme",
    "adolescents", "children", "elderly", "households", "firms", "organizations",
  ],
  intervention: [
    "pengaruh", "efektivitas", "efek", "dampak", "implementasi", "penerapan",
    "penggunaan", "pemanfaatan", "pengembangan", "perancangan", "rancang bangun",
    "analisis", "evaluasi", "strategi", "model", "media", "aplikasi", "sistem",
    "program", "pelatihan", "pendekatan", "metode", "kebijakan", "terapi",
    "intervensi", "gamifikasi", "e-learning", "blended learning", "pembelajaran",
    "kurikulum", "artificial intelligence", "kecerdasan buatan", "ai", "chatbot",
    "iot", "machine learning", "deep learning", "digital", "digitalisasi",
    "literasi", "motivasi", "kepemimpinan", "budaya organisasi", "kompensasi",
    "disiplin kerja", "work from home", "remote work", "hybrid", "crm", "erp",
    "marketing", "pemasaran", "promosi", "branding", "harga", "kualitas layanan",
    "service quality", "tata kelola", "good governance", "smart city", "desa digital",
    "energi terbarukan", "pupuk", "irigasi", "varietas", "telemedicine",
    "vaksinasi", "edukasi", "konseling", "mindfulness", "peer tutoring",
  ],
  outcome: [
    "hasil belajar", "prestasi", "kinerja", "kepuasan", "loyalitas", "minat",
    "partisipasi", "keterlibatan", "engagement", "produktivitas", "kualitas",
    "efisiensi", "efektivitas biaya", "pendapatan", "keuntungan", "laba",
    "perilaku", "sikap", "pengetahuan", "keterampilan", "kemampuan", "niat",
    "keputusan", "adopsi", "retensi", "turnover", "stres", "burnout", "kecemasan",
    "kesejahteraan", "keberlanjutan", "akurasi", "performa", "daya saing",
    "kepatuhan", "kesadaran", "pemahaman", "motivasi belajar", "hasil panen",
    "produksi", "emisi", "pencemaran", "kesehatan mental", "resiliensi",
    "performance", "satisfaction", "loyalty", "intention", "adoption",
    "productivity", "profitability", "compliance", "awareness", "achievement",
    "outcomes", "wellbeing", "sustainability", "efficiency", "quality",
  ],
  design: [
    "eksperimen", "kuasi eksperimen", "quasi", "rct", "randomized", "survei",
    "survey", "kualitatif", "kuantitatif", "mixed method", "metode campuran",
    "studi kasus", "etnografi", "fenomenologi", "grounded theory", "longitudinal",
    "cross-sectional", "kohort", "deskriptif", "korelasional", "eksplanatori",
    "r&d", "research and development", "design-based", "action research", "ptk",
    "penelitian tindakan", "meta-analisis", "systematic review", "bibliometrik",
    "sem", "pls", "regresi", "panel", "time series", "difference in difference",
    "propensity score", "eksperimen semu", "deskriptif kualitatif",
  ],
  theory: [
    "teori", "theory", "framework", "kerangka", "tam", "technology acceptance",
    "utaut", "tpb", "theory of planned behavior", "sdt", "self-determination",
    "rbv", "resource-based", "stakeholder", "institutional theory", "neo-institusional",
    "konstruktivisme", "behaviorisme", "kognitif sosial", "social cognitive",
    "expectancy", "contingency", "dynamic capability", "servqual", "delone",
    "mclean", "signaling", "agency theory", "absorptive capacity", "job demand",
    "conservation of resources", "equity theory", "attribution", "diffusion of innovation",
    "socio-technical", "activity theory", "community of practice",
  ],
  context: [
    "di indonesia", "indonesia", "di jawa", "jawa", "sumatera", "kalimantan",
    "sulawesi", "bali", "nusa tenggara", "papua", "di sekolah", "di desa",
    "di kota", "di kabupaten", "di provinsi", "lokal", "daerah", "pedesaan",
    "perkotaan", "pesisir", "3t", "terpencil", "pandemi", "pasca pandemi",
    "era digital", "industri 4.0", "society 5.0", "revolusi industri",
    "negara berkembang", "developing country", "rural", "urban", "post-pandemic",
  ],
  relation: [
    "pengaruh", "hubungan", "dampak", "efek", "kontribusi", "determinan",
    "faktor", "mediasi", "moderasi", "peran", "pengaruh mediasi",
    "pengaruh moderasi", "effect of", "impact of", "influence of", "relationship",
    "determinants", "mediating", "moderating", "role of",
  ],
  comparison: [
    "dibandingkan", "komparasi", "perbandingan", "versus", "vs", "lebih baik",
    "comparison", "compared", "comparative", "between",
  ],
} as const;

const FIELD_TERMS: Record<string, string[]> = {
  Pendidikan: ["pembelajaran", "kurikulum", "guru", "siswa", "sekolah", "literasi", "asesmen"],
  "Kesehatan & Kedokteran": ["pasien", "klinis", "terapi", "kesehatan", "rumah sakit", "perawat"],
  "Bisnis & Manajemen": ["kinerja", "pemasaran", "strategi", "organisasi", "konsumen", "loyalitas"],
  "Teknologi Informasi & Ilmu Komputer": ["sistem", "aplikasi", "algoritma", "data", "keamanan", "pengguna"],
  Teknik: ["desain", "material", "struktur", "efisiensi", "prototipe", "manufaktur"],
  "Pertanian & Pangan": ["panen", "tanaman", "pupuk", "petani", "produksi", "pangan"],
  Lingkungan: ["emisi", "limbah", "pencemaran", "iklim", "konservasi", "energi"],
  "Sosial & Psikologi": ["perilaku", "sikap", "komunitas", "identitas", "kesejahteraan", "persepsi"],
  "Hukum & Kebijakan": ["regulasi", "kebijakan", "hukum", "penegakan", "perlindungan", "hak"],
  "Ekonomi & Keuangan": ["investasi", "inflasi", "pendapatan", "pasar", "keuangan", "pertumbuhan"],
};

const APPLIED_FIELDS = new Set([
  "Pendidikan",
  "Kesehatan & Kedokteran",
  "Bisnis & Manajemen",
  "Teknik",
  "Pertanian & Pangan",
  "Lingkungan",
  "Hukum & Kebijakan",
]);

const THEORY_HEAVY_FIELDS = new Set([
  "Sosial & Psikologi",
  "Pendidikan",
  "Bisnis & Manajemen",
  "Ekonomi & Keuangan",
]);

function norm(s: string): string {
  return s.toLowerCase().replace(/[^\p{L}\p{N}\s&/-]/gu, " ").replace(/\s+/g, " ").trim();
}

function findFirst(text: string, list: readonly string[]): string | null {
  const t = ` ${norm(text)} `;
  // Longest match first so "hasil belajar" wins over "belajar".
  const sorted = [...list].sort((a, b) => b.length - a.length);
  for (const term of sorted) {
    if (t.includes(` ${norm(term)} `) || t.includes(` ${norm(term)}`)) return term;
  }
  return null;
}

function clamp(n: number, lo = 0, hi = 100): number {
  return Math.max(lo, Math.min(hi, Math.round(n)));
}

export function extractKeywords(title: string, field: string, limit = 8): string[] {
  const words = norm(title)
    .split(" ")
    .filter((w) => w.length >= 4 && !STOPWORDS.has(w) && !/^\d+$/.test(w));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const w of words) {
    if (seen.has(w)) continue;
    seen.add(w);
    out.push(w);
    if (out.length >= limit) break;
  }
  const fieldTerms = FIELD_TERMS[field] ?? [];
  for (const t of fieldTerms) {
    if (out.length >= limit + 2) break;
    if (!seen.has(t)) {
      seen.add(t);
      out.push(t);
    }
  }
  return out;
}

// ── PICOS ────────────────────────────────────────────────────────────────────
function buildPicos(title: string, scopeNote: string | null): {
  picos: PicosComponent[];
  detected: AnalysisResult["detected"];
} {
  const text = `${title} ${scopeNote ?? ""}`;
  const population = findFirst(text, LEX.population);
  const intervention = findFirst(text, LEX.intervention);
  const outcome = findFirst(text, LEX.outcome);
  const design = findFirst(text, LEX.design);
  const theory = findFirst(text, LEX.theory);
  const context = findFirst(text, LEX.context);
  const relation = findFirst(text, LEX.relation);
  const comparison = findFirst(text, LEX.comparison);

  const picos: PicosComponent[] = [
    {
      key: "population",
      label: "Population",
      value: population,
      detected: !!population,
      hint: "Siapa/apa yang diteliti — subjek, unit analisis, atau lokasi.",
    },
    {
      key: "intervention",
      label: "Intervention / Phenomenon",
      value: intervention,
      detected: !!intervention,
      hint: "Perlakuan, variabel bebas, atau fenomena yang disorot.",
    },
    {
      key: "comparison",
      label: "Comparison",
      value: comparison,
      detected: !!comparison,
      hint: "Pembanding: kelompok kontrol, kondisi lain, atau periode lain.",
    },
    {
      key: "outcome",
      label: "Outcome",
      value: outcome,
      detected: !!outcome,
      hint: "Hasil yang diukur — variabel terikat atau dampak yang diharapkan.",
    },
    {
      key: "design",
      label: "Study design",
      value: design,
      detected: !!design,
      hint: "Rancangan penelitian yang dinyatakan (eksperimen, survei, kualitatif, …).",
    },
  ];

  return {
    picos,
    detected: {
      population,
      intervention,
      outcome,
      design,
      hasComparison: !!comparison,
      hasTheory: !!theory,
      hasContext: !!context,
      hasRelation: !!relation,
    },
  };
}

// ── Bibliometric signals ─────────────────────────────────────────────────────
interface Signals {
  volume: number; // 0..1 — how crowded the literature is
  growth: number; // 0..1 — how fast it is growing
  uncited: number; // 0..1 — share of uncited work
  citationStrength: number; // 0..1
  hasData: boolean;
}

function deriveSignals(bib: Bibliometrics | null): Signals {
  if (!bib || bib.sourcesUsed.length === 0) {
    return { volume: 0.5, growth: 0.5, uncited: 0.5, citationStrength: 0.5, hasData: false };
  }
  const counts = [bib.counts.crossref, bib.counts.openalex, bib.counts.semanticscholar].filter(
    (c): c is number => typeof c === "number" && c > 0,
  );
  // The SMALLEST count, not the median. Crossref's number is a relevance estimate
  // that overcounts by orders of magnitude (measured: 1.1M vs OpenAlex's 1,416 for
  // the same title), so a median would let the loosest index decide the volume
  // signal. The smallest count is the conservative reading of "how much literature
  // is really on this topic", which is the direction an error should point.
  const medianCount = counts.length ? Math.min(...counts) : 0;
  // log10(1e6) ≈ 6 → a million hits saturates the scale.
  const volume = Math.max(0, Math.min(1, Math.log10(Math.max(medianCount, 1)) / 6));

  const g = bib.growth5y?.median;
  const growth = g === null || g === undefined ? 0.5 : Math.max(0, Math.min(1, (g + 0.2) / 1.4));

  const pct = bib.citations.available ? bib.citations.pctUncited : null;
  const uncited = pct === null ? 0.5 : Math.max(0, Math.min(1, pct / 100));

  const med = bib.citations.available ? bib.citations.medianCitations : null;
  const citationStrength =
    med === null ? 0.5 : Math.max(0, Math.min(1, Math.log10(Math.max(med, 1)) / 2.5));

  return { volume, growth, uncited, citationStrength, hasData: true };
}

function median(nums: number[]): number {
  if (!nums.length) return 0;
  const s = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** Exported for the growth/trend helpers and for tests. */
export { median };

// ── Gap scoring ──────────────────────────────────────────────────────────────
function scoreGaps(
  detected: AnalysisResult["detected"],
  field: string,
  researchType: ResearchType,
  scopeNote: string | null,
  sig: Signals,
): GapScore[] {
  const d = detected;
  const applied = APPLIED_FIELDS.has(field);
  const theoryHeavy = THEORY_HEAVY_FIELDS.has(field);
  const isAdvanced = researchType === "disertasi" || researchType === "tesis";

  const build = (
    id: GapId,
    base: number,
    drivers: GapDriver[],
    basis: string,
    howToClose: string,
  ): GapScore => {
    const meta = GAP_TYPES.find((g) => g.id === id)!;
    const total = clamp(base + drivers.reduce((s, x) => s + x.points, 0));
    return {
      id,
      label: meta.label,
      short: meta.short,
      score: total,
      drivers,
      basis,
      howToClose,
    };
  };

  const gaps: GapScore[] = [
    build(
      "population",
      42,
      [
        { label: d.population ? "Populasi dinyatakan" : "Populasi tidak dinyatakan", points: d.population ? -10 : 18 },
        { label: d.hasContext ? "Konteks lokal disebut" : "Konteks/geografi tidak disebut", points: d.hasContext ? 6 : 10 },
        { label: "Volume literatur tinggi → ruang populasi baru", points: Math.round(sig.volume * 14) },
        { label: "Catatan konteks pengguna memberi sudut populasi", points: scopeNote ? 6 : 0 },
      ],
      d.population
        ? `Populasi terdeteksi ("${d.population}"), tetapi konteks ${d.hasContext ? "lokal sudah disebut" : "geografis belum disebut"}.`
        : "Judul belum menyebut subjek/unit analisis, sehingga populasi masih terbuka lebar.",
      "Ganti atau persempit populasi: subjek yang belum diteliti, wilayah berbeda, atau kelompok rentan yang terlewat.",
    ),
    build(
      "empirical",
      38,
      [
        { label: d.outcome ? "Outcome terukur dinyatakan" : "Outcome tidak dinyatakan", points: d.outcome ? -12 : 20 },
        { label: d.hasRelation ? "Hubungan antar-variabel eksplisit" : "Hubungan antar-variabel tidak eksplisit", points: d.hasRelation ? -8 : 14 },
        { label: "Banyak publikasi minim sitasi → bukti belum terkonsolidasi", points: Math.round(sig.uncited * 16) },
        { label: "Pertumbuhan literatur cepat", points: Math.round(sig.growth * 8) },
      ],
      d.outcome
        ? `Outcome "${d.outcome}" sudah jelas, jadi celah empiris lebih terletak pada replikasi dan pengujian di konteks lain.`
        : "Tidak ada outcome terukur di judul — klaim apa pun belum bisa diuji dengan data.",
      "Rumuskan hipotesis yang bisa diuji dan uji dengan data primer di konteks yang belum pernah dipakai.",
    ),
    build(
      "methodological",
      40,
      [
        { label: d.design ? "Desain penelitian dinyatakan" : "Desain penelitian tidak dinyatakan", points: d.design ? -14 : 22 },
        { label: "Tingkat studi menuntut desain lebih kuat", points: isAdvanced ? 10 : 4 },
        { label: "Literatur padat → desain baru lebih bernilai", points: Math.round(sig.volume * 12) },
        { label: "Pertumbuhan cepat → metode lama cepat usang", points: Math.round(sig.growth * 6) },
      ],
      d.design
        ? `Desain "${d.design}" sudah disebut; celah metodologis ada pada penguatan (longitudinal, mixed method, atau analisis kausal).`
        : "Judul tidak menyebut rancangan penelitian, sehingga pendekatan metodologis masih bebas.",
      "Pakai desain yang jarang dipakai pada topik ini: longitudinal, eksperimen semu, mixed method, atau analisis kausal.",
    ),
    build(
      "knowledge",
      36,
      [
        { label: d.hasRelation ? "Hubungan variabel sudah dirumuskan" : "Hubungan variabel belum dirumuskan", points: d.hasRelation ? -14 : 20 },
        { label: d.outcome ? "Outcome jelas" : "Outcome belum jelas", points: d.outcome ? -8 : 14 },
        { label: "Literatur masih tipis → pengetahuan belum terbentuk", points: Math.round((1 - sig.volume) * 18) },
        { label: "Topik sedang tumbuh", points: Math.round(sig.growth * 10) },
      ],
      d.hasRelation
        ? "Hubungan variabel sudah eksplisit, jadi celah pengetahuan menyempit ke mekanisme yang belum dijelaskan."
        : "Belum ada hubungan antar-variabel yang dirumuskan — inilah celah pengetahuan paling dasar.",
      "Ajukan pertanyaan 'bagaimana' dan 'mengapa', bukan hanya 'apakah ada pengaruh'.",
    ),
    build(
      "theoretical",
      34,
      [
        { label: d.hasTheory ? "Lensa teori disebut" : "Tidak ada lensa teori", points: d.hasTheory ? -18 : 24 },
        { label: d.hasComparison ? "Ada pembanding" : "Tidak ada pembanding", points: d.hasComparison ? -6 : 12 },
        { label: "Bidang menuntut landasan teori kuat", points: theoryHeavy ? 12 : 4 },
        { label: "Literatur padat → teori mapan perlu diuji ulang", points: Math.round(sig.volume * 10) },
      ],
      d.hasTheory
        ? "Sudah ada lensa teori, sehingga celah teoretis bergeser ke pengujian mediasi/moderasi atau perluasan teori."
        : "Tidak ada teori yang disebut, sehingga penjelasan mekanisme masih terbuka.",
      "Terapkan teori yang belum dipakai pada konteks ini, atau uji mekanisme mediasi/moderasi yang menjelaskan hubungan.",
    ),
    build(
      "evidence",
      30,
      [
        { label: "Proporsi publikasi tanpa sitasi", points: Math.round(sig.uncited * 26) },
        { label: "Volume literatur besar → temuan berpotensi bertentangan", points: Math.round(sig.volume * 18) },
        { label: "Pertumbuhan cepat → bukti belum matang", points: Math.round(sig.growth * 10) },
        { label: d.hasComparison ? "Ada pembanding untuk sintesis" : "Tidak ada pembanding", points: d.hasComparison ? 4 : 8 },
      ],
      sig.hasData
        ? `Sinyal bukti dihitung dari ${Math.round(sig.uncited * 100)}% publikasi tanpa sitasi dan volume literatur.`
        : "Tanpa data bibliometrik, celah bukti hanya bisa dinilai dari struktur judul.",
      "Lakukan sintesis sistematis atau replikasi terkontrol untuk memetakan temuan yang saling bertentangan.",
    ),
    build(
      "practical",
      32,
      [
        { label: "Bidang terapan → jarak riset–praktik relevan", points: applied ? 14 : 4 },
        { label: "Catatan konteks praktik diberikan", points: scopeNote ? 16 : 0 },
        { label: d.outcome ? "Outcome operasional jelas" : "Outcome belum operasional", points: d.outcome ? -6 : 12 },
        { label: "Literatur padat tetapi adopsi praktik tertinggal", points: Math.round(sig.volume * 12) },
      ],
      scopeNote
        ? "Catatan konteks menunjukkan ada praktik lapangan yang bisa dibandingkan dengan temuan akademik."
        : "Tidak ada konteks praktik yang disebut, sehingga jarak riset–praktik belum bisa dipastikan.",
      "Bandingkan prosedur/kebijakan yang berjalan di lapangan dengan temuan akademik, lalu uji kesenjangannya.",
    ),
  ];

  return gaps;
}

// ── Opportunity score ────────────────────────────────────────────────────────
export function computeOpportunity(gaps: GapScore[], sig: Signals): number {
  const meanGap = gaps.reduce((s, g) => s + g.score, 0) / gaps.length;
  const room = clamp(100 - 50 * sig.volume + 30 * sig.growth);
  return clamp(0.6 * meanGap + 0.4 * room);
}

// ── Narrative pieces ─────────────────────────────────────────────────────────
function buildQuestions(
  detected: AnalysisResult["detected"],
  gaps: GapScore[],
  field: string,
): ResearchQuestion[] {
  const pop = detected.population ?? "kelompok sasaran yang belum diteliti";
  const inter = detected.intervention ?? "intervensi yang diuji";
  const out = detected.outcome ?? "outcome yang relevan";
  const top = [...gaps].sort((a, b) => b.score - a.score);
  const label = (id: GapId) => GAP_TYPES.find((g) => g.id === id)!.label;

  const pool: Array<{ q: string; id: GapId }> = [
    {
      q: `Sejauh mana ${inter} memengaruhi ${out} pada ${pop} di konteks yang belum pernah diteliti?`,
      id: "population",
    },
    {
      q: `Bagaimana mekanisme ${inter} bekerja terhadap ${out} pada ${pop} — variabel apa yang memediasi dan memoderasi?`,
      id: "knowledge",
    },
    {
      q: `Apakah temuan tentang ${inter} dan ${out} tetap konsisten bila diuji dengan desain longitudinal atau eksperimen semu?`,
      id: "methodological",
    },
    {
      q: `Teori apa yang paling mampu menjelaskan hubungan ${inter}–${out} pada ${pop}, dan di mana teori yang ada gagal menjelaskannya?`,
      id: "theoretical",
    },
    {
      q: `Mengapa praktik di lapangan pada bidang ${field} berbeda dari temuan akademik tentang ${inter}?`,
      id: "practical",
    },
    {
      q: `Seberapa besar dan seberapa stabil efek ${inter} terhadap ${out} bila dibandingkan dengan kondisi tanpa intervensi?`,
      id: "empirical",
    },
    {
      q: `Bagaimana hasil studi tentang ${inter}–${out} tersebar, dan di bagian mana bukti saling bertentangan?`,
      id: "evidence",
    },
  ];

  // Order by the strength of the gap that produced each question, keep 5.
  const ranked = pool
    .map((p) => ({ ...p, score: gaps.find((g) => g.id === p.id)?.score ?? 0 }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  // Guarantee the two strongest gaps are represented.
  for (const g of top.slice(0, 2)) {
    if (!ranked.some((r) => r.id === g.id)) {
      const found = pool.find((p) => p.id === g.id);
      if (found) ranked[ranked.length - 1] = { ...found, score: g.score };
    }
  }

  return ranked.map((r) => ({ question: r.q, gapId: r.id, gapLabel: label(r.id) }));
}

function buildNovelty(detected: AnalysisResult["detected"], field: string): NoveltyAngle[] {
  const pop = detected.population ?? "populasi baru";
  const inter = detected.intervention ?? "variabel bebas";
  const out = detected.outcome ?? "outcome";
  return [
    {
      title: "Ganti populasi",
      detail: `Uji hubungan ${inter}–${out} pada ${pop} yang berbeda: jenjang, sektor, atau wilayah yang belum tercakup literatur.`,
    },
    {
      title: "Ganti desain",
      detail: "Ubah dari cross-sectional menjadi longitudinal atau eksperimen semu, sehingga arah sebab-akibat bisa diuji.",
    },
    {
      title: "Tambah moderator",
      detail: `Tambahkan variabel moderator (mis. literasi digital, dukungan pimpinan, jenis kelamin) untuk melihat kapan efek ${inter} menguat.`,
    },
    {
      title: "Tambah mediator",
      detail: `Uji mekanisme: apakah ${out} berubah karena mediasi motivasi, kepercayaan, atau persepsi kemudahan?`,
    },
    {
      title: "Konteks lokal",
      detail: `Replikasi di konteks Indonesia — ${field} — dengan instrumen yang diadaptasi dan diuji validitasnya.`,
    },
    {
      title: "Komparasi",
      detail: "Bandingkan dua kelompok, dua kebijakan, atau dua periode untuk menguji klaim yang selama ini hanya diuji pada satu kondisi.",
    },
  ];
}

function buildSearchStrings(title: string, keywords: string[], detected: AnalysisResult["detected"]): SearchString[] {
  const core = keywords.slice(0, 4);
  const coreQ = core.map((k) => `"${k}"`).join(" AND ");
  const popQ = detected.population ? `"${detected.population}"` : `"${core[0] ?? "population"}"`;
  const outQ = detected.outcome ? `"${detected.outcome}"` : `"${core[1] ?? "outcome"}"`;
  const methodQ = detected.design ? `"${detected.design}"` : `"longitudinal" OR "mixed method" OR "quasi-experiment"`;

  return [
    {
      label: "Inti topik",
      query: coreQ || `"${title.slice(0, 60)}"`,
      note: "Mulai dari sini: paling sempit, paling relevan.",
    },
    {
      label: "Populasi + outcome",
      query: `${popQ} AND ${outQ}`,
      note: "Untuk memetakan studi pada subjek dan hasil yang sama.",
    },
    {
      label: "Metode",
      query: `${coreQ || popQ} AND (${methodQ})`,
      note: "Untuk mencari studi dengan desain yang ingin kamu pakai atau lawan.",
    },
  ];
}

function buildMethods(
  researchType: ResearchType,
  field: string,
  detected: AnalysisResult["detected"],
): MethodPlan {
  const quantitative = !detected.design || !/kualitatif|fenomenologi|etnografi|studi kasus|grounded/i.test(detected.design);
  const design = detected.design
    ? `Mengacu pada desain yang sudah disebut: ${detected.design}.`
    : quantitative
      ? "Kuantitatif korelasional/eksplanatori (atau eksperimen semu bila intervensi memungkinkan)."
      : "Kualitatif deskriptif dengan wawancara mendalam.";

  const sampleSize = quantitative
    ? "Slovin: n = N / (1 + N·e²) dengan e = 0,05. Bila populasi tak diketahui, gunakan Lemeshow: n = Z²·p(1−p)/e² ≈ 384 (p = 0,5; e = 0,05). Untuk SEM-PLS, minimal 10× jumlah indikator terbesar."
    : "Purposive sampai jenuh data (umumnya 8–15 partisipan per kelompok); laporkan kriteria kejenuhan, bukan angka bulat.";

  const analysis = quantitative
    ? "Uji asumsi klasik → regresi berganda; bila model melibatkan mediasi/moderasi gunakan SEM-PLS (SmartPLS) atau PROCESS."
    : "Analisis tematik (Braun & Clarke) dengan triple coding dan member checking.";

  const instruments = quantitative
    ? "Kuesioner Likert 1–5 yang diadaptasi dari studi sebelumnya; uji validitas (CFA) dan reliabilitas (Cronbach's α ≥ 0,70)."
    : "Panduan wawancara semi-terstruktur + observasi + dokumentasi; uji kredibilitas lewat triangulasi sumber.";

  const approach =
    researchType === "disertasi"
      ? "Campuran (mixed method sequential explanatory) — tuntutan disertasi biasanya menuntut kontribusi teoretis dan bukti empiris sekaligus."
      : researchType === "tesis"
        ? "Kuantitatif dengan pengujian model, dilengkapi wawancara konfirmatori singkat."
        : "Satu pendekatan utama saja — jangan mencampur bila waktu dan izin terbatas.";

  return {
    design,
    approach,
    sampling: quantitative
      ? "Probability sampling — stratified random sampling bila populasi berlapis (mis. per jenjang/sektor)."
      : "Non-probability — purposive sampling dengan kriteria eksplisit.",
    sampleSize,
    instruments,
    analysis: `${analysis} Bidang ${field} biasanya menuntut pelaporan effect size, bukan hanya nilai p.`,
  };
}

function buildRisks(detected: AnalysisResult["detected"], researchType: ResearchType): RiskItem[] {
  const risks: RiskItem[] = [
    {
      risk: "Topik ternyata sudah banyak diteliti dengan judul yang mirip.",
      mitigation: "Jalankan string Boolean di tiga sumber, lalu dokumentasikan 10 studi terdekat dan tunjukkan bedanya secara eksplisit di latar belakang.",
    },
    {
      risk: detected.population
        ? "Akses ke populasi terbatas (izin, kerahasiaan, atau jumlah responden)."
        : "Populasi belum jelas, sehingga izin dan kriteria sampel bisa berubah di tengah jalan.",
      mitigation: "Kunci populasi dan unit analisis di proposal; siapkan surat izin dan satu populasi cadangan.",
    },
    {
      risk: "Instrumen belum tervalidasi pada konteks lokal.",
      mitigation: "Lakukan adaptasi lintas budaya, uji coba 30 responden, lalu laporkan hasil uji validitas dan reliabilitas.",
    },
    {
      risk:
        researchType === "skripsi"
          ? "Cakupan terlalu luas untuk satu semester."
          : "Kontribusi teoretis sulit dibuktikan bila hanya mengulang model yang sudah mapan.",
      mitigation:
        researchType === "skripsi"
          ? "Persempit ke satu hubungan utama dan satu konteks; buang variabel yang tidak diuji."
          : "Tetapkan satu klaim teoretis yang ingin diuji dan satu klaim yang ingin dibantah, sejak proposal.",
    },
  ];
  return risks;
}

function buildVerdictSentences(
  score: number,
  gaps: GapScore[],
  sig: Signals,
  sourcesUsed: number,
): string[] {
  const top = [...gaps].sort((a, b) => b.score - a.score).slice(0, 2);
  const s1 =
    score >= 80
      ? "Topik ini punya ruang penelitian yang lebar: celah strukturalnya besar dan literaturnya belum padat."
      : score >= 60
        ? "Topik ini layak dikerjakan, dengan syarat sudut pandangnya dipersempit dan dibedakan dari studi terdekat."
        : score >= 40
          ? "Topik ini bisa dikerjakan, tetapi risikonya sedang: kamu perlu sudut yang jelas agar tidak mengulang studi yang sudah ada."
          : "Topik ini berisiko tinggi: literaturnya padat dan celah strukturalnya tipis, sehingga kebaruan harus dibangun dengan sengaja.";

  const s2 = `Celah terkuat ada pada ${top[0].label} (${top[0].score}) dan ${top[1].label} (${top[1].score}).`;

  const s3 = sig.hasData
    ? `Penilaian ini memakai sinyal bibliometrik dari ${sourcesUsed} sumber; volume literatur ${sig.volume > 0.66 ? "tinggi" : sig.volume > 0.33 ? "sedang" : "rendah"} dan pertumbuhan ${sig.growth > 0.6 ? "cepat" : sig.growth > 0.35 ? "moderat" : "lambat"}.`
    : "Penilaian ini murni struktural — tidak ada sumber bibliometrik yang menjawab, jadi angka volume literatur tidak dipakai.";

  return [s1, s2, s3];
}

// ── Public entry point ───────────────────────────────────────────────────────
export interface EngineInput {
  title: string;
  field: string;
  researchType: ResearchType;
  scopeNote: string | null;
  bibliometrics: Bibliometrics | null;
}

export interface EngineOutput {
  result: AnalysisResult;
  opportunityScore: number;
  verdict: ReturnType<typeof verdictFor>;
}

export function runGapEngine(input: EngineInput): EngineOutput {
  const { picos, detected } = buildPicos(input.title, input.scopeNote);
  const sig = deriveSignals(input.bibliometrics);
  const gaps = scoreGaps(detected, input.field, input.researchType, input.scopeNote, sig);
  const opportunityScore = computeOpportunity(gaps, sig);
  const keywords = extractKeywords(input.title, input.field);

  const result: AnalysisResult = {
    picos,
    gaps,
    questions: buildQuestions(detected, gaps, input.field),
    noveltyAngles: buildNovelty(detected, input.field),
    searchStrings: buildSearchStrings(input.title, keywords, detected),
    methods: buildMethods(input.researchType, input.field, detected),
    risks: buildRisks(detected, input.researchType),
    keywords,
    verdictSentences: buildVerdictSentences(
      opportunityScore,
      gaps,
      sig,
      input.bibliometrics?.sourcesUsed.length ?? 0,
    ),
    detected,
  };

  return { result, opportunityScore, verdict: verdictFor(opportunityScore) };
}
