import { Link } from "wouter";
import { ArrowRight, Search, Layers, GitBranch, ShieldCheck, ExternalLink, Sparkles } from "lucide-react";
import AppShell from "@/components/AppShell";
import { useAuth } from "@/_core/useAuth";
import { GAP_TYPES } from "@shared/gaplens";

const STEPS = [
  {
    n: "01",
    title: "Masukkan calon judul",
    body: "Tulis topik atau judul penelitian, pilih bidang ilmu dan jenis studi. Catatan konteks opsional membantu menajamkan analisis.",
    Icon: Search,
  },
  {
    n: "02",
    title: "Tiga sumber dihubungi",
    body: "Crossref, OpenAlex, dan Semantic Scholar diambil langsung dari server: hitungan publikasi, tren per tahun, jurnal teratas, dan sitasi.",
    Icon: Layers,
  },
  {
    n: "03",
    title: "Baca peta celahnya",
    body: "Tujuh tipe celah dinilai, pertanyaan penelitian dirumuskan, string pencarian disiapkan, dan metodologi disarankan.",
    Icon: GitBranch,
  },
];

const SAMPLE_GAPS = [
  { label: "Population Gap", score: 78 },
  { label: "Empirical Gap", score: 64 },
  { label: "Methodological Gap", score: 71 },
  { label: "Knowledge Gap", score: 58 },
  { label: "Theoretical Gap", score: 66 },
  { label: "Evidence Gap", score: 49 },
  { label: "Practical–Knowledge Conflict", score: 55 },
];

/** Hand-drawn style monochrome line illustration with a periwinkle accent. */
function HeroDoodle() {
  return (
    <svg
      viewBox="0 0 320 300"
      fill="none"
      aria-hidden
      className="h-full w-full"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path
        d="M62 78c22-38 78-52 122-38 44 14 78 52 84 96 6 44-18 88-58 106-40 18-92 12-122-18-30-30-48-108-26-146Z"
        fill="var(--accent)"
      />
      <circle cx="132" cy="126" r="52" stroke="var(--foreground)" strokeWidth="2.4" />
      <path d="M170 164l40 40" stroke="var(--foreground)" strokeWidth="2.4" />
      <path
        d="M104 146v-26M118 146v-40M132 146v-18M146 146v-32M160 146v-12"
        stroke="var(--foreground)"
        strokeWidth="2"
        opacity="0.55"
      />
      <path d="M100 152h64" stroke="var(--foreground)" strokeWidth="2" opacity="0.55" />
      <path d="M228 70l4.5 12 12 4.5-12 4.5-4.5 12-4.5-12-12-4.5 12-4.5 4.5-12Z" fill="var(--primary)" />
      <path
        d="M86 214c22 22 60 34 98 26 20-4 38-14 50-28"
        stroke="var(--foreground)"
        strokeWidth="2"
        opacity="0.45"
      />
      <path d="M226 206l10 6-3 12" stroke="var(--foreground)" strokeWidth="2" opacity="0.45" />
      <circle cx="64" cy="196" r="4" stroke="var(--foreground)" strokeWidth="1.8" opacity="0.4" />
      <circle cx="252" cy="152" r="6" stroke="var(--primary)" strokeWidth="2" opacity="0.7" />
      <path d="M240 246c10-6 22-6 32 0" stroke="var(--foreground)" strokeWidth="1.8" opacity="0.35" />
    </svg>
  );
}

export default function Home() {
  const { user } = useAuth();
  const cta = user ? "/analisis/baru" : "/signup";

  return (
    <AppShell wide>
      {/* Hero */}
      <section className="relative overflow-hidden rounded-[24px] bg-card px-6 py-12 shadow-[0_10px_30px_rgba(30,29,59,0.04)] sm:px-12 sm:py-16">
        <div className="relative grid gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
          <div className="max-w-[640px]">
            <span className="inline-flex items-center gap-2 rounded-full bg-secondary px-3 py-1.5 text-[0.6875rem] font-semibold uppercase tracking-[0.1em] text-primary">
              <span className="h-1.5 w-1.5 rounded-full bg-mint" />
              Crossref · OpenAlex · Semantic Scholar
            </span>

            <h1 className="t-display mt-5">Temukan celah penelitian sebelum orang lain menemukannya.</h1>

            <p className="t-body mt-5 max-w-[540px] text-muted-foreground">
              Masukkan topik atau calon judul skripsi, tesis, atau artikel. GapLens memetakan tujuh tipe
              celah penelitian, merumuskan pertanyaan penelitian, dan menyiapkan strategi pencarian
              literatur, dengan data bibliometrik nyata dari tiga indeks terbuka.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                to={cta}
                className="focus-ring inline-flex h-12 items-center gap-2 rounded-full bg-foreground px-6 text-[0.875rem] font-semibold text-background shadow-[0_14px_30px_-16px_rgba(30,29,59,0.8)] transition-opacity hover:opacity-90"
              >
                Analisis judul saya
                <ArrowRight className="h-4 w-4" />
              </Link>
              {!user && (
                <Link
                  to="/login"
                  className="focus-ring inline-flex h-12 items-center rounded-full bg-secondary px-6 text-[0.875rem] font-semibold text-secondary-foreground transition-colors hover:bg-secondary/70"
                >
                  Sudah punya akun
                </Link>
              )}
            </div>

            <p className="mt-6 flex items-start gap-2 text-[0.75rem] leading-relaxed text-muted-foreground">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              <span>
                Skor gap bersifat <strong className="font-semibold text-foreground">heuristik</strong> berbasis
                taksonomi Miles (2017), bukan systematic review. Setiap angka bibliometrik membawa label
                sumbernya, dan sumber yang gagal dinyatakan gagal.
              </span>
            </p>
          </div>

          <div className="hidden lg:block">
            <div className="mx-auto max-w-[320px]">
              <HeroDoodle />
            </div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="mt-14">
        <p className="t-caption">Cara kerja</p>
        <h2 className="t-h2 mt-2">Tiga langkah, satu laporan.</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {STEPS.map(({ n, title, body, Icon }) => (
            <div key={n} className="paper-card p-6">
              <div className="flex items-center justify-between">
                <span className="flex h-11 w-11 items-center justify-center rounded-[15px] bg-secondary text-primary">
                  <Icon className="h-[1.15rem] w-[1.15rem]" />
                </span>
                <span className="t-mono text-[0.75rem] font-semibold text-muted-foreground">{n}</span>
              </div>
              <h3 className="t-h3 mt-4">{title}</h3>
              <p className="mt-2 text-[0.8125rem] leading-relaxed text-muted-foreground">{body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Sample output */}
      <section className="mt-14 grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
        <div className="paper-card-raised min-w-0 p-6">
          <div className="flex items-center justify-between">
            <p className="t-caption">Contoh keluaran</p>
            <span className="rounded-full bg-muted px-2.5 py-1 text-[0.625rem] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
              contoh · bukan data nyata
            </span>
          </div>
          <h3 className="t-h3 mt-3">
            “Pengaruh gamifikasi terhadap keterlibatan mahasiswa dalam pembelajaran daring”
          </h3>
          <p className="mt-1 text-[0.75rem] text-muted-foreground">Pendidikan · Skripsi</p>

          <div className="mt-5 space-y-3">
            {SAMPLE_GAPS.map((g) => (
              <div key={g.label}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-[0.8125rem] font-medium">{g.label}</span>
                  <span className="t-mono text-[0.75rem] font-semibold text-muted-foreground">{g.score}</span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${g.score}%`,
                      background: g.score >= 70 ? "var(--mint)" : g.score >= 50 ? "var(--primary)" : "var(--coral)",
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="min-w-0 space-y-4">
          <div className="paper-card p-6">
            <p className="t-caption">Pertanyaan penelitian kandidat</p>
            <p className="mt-3 text-[0.9375rem] leading-relaxed">
              “Bagaimana mekanisme gamifikasi memengaruhi keterlibatan mahasiswa: apakah motivasi
              intrinsik memediasi, dan apakah efeknya berbeda pada mahasiswa tahun pertama?”
            </p>
            <p className="mt-3 text-[0.75rem] text-muted-foreground">
              Tertaut ke <span className="font-semibold text-foreground">Knowledge Gap</span> · contoh
            </p>
          </div>

          <div className="paper-card p-6">
            <p className="t-caption">String pencarian</p>
            <pre className="t-mono mt-3 overflow-x-auto whitespace-pre-wrap break-words rounded-[14px] bg-muted px-3.5 py-3 text-[0.75rem] leading-relaxed">
              "gamifikasi" AND "keterlibatan" AND "pembelajaran daring"
            </pre>
            <div className="mt-3 flex flex-wrap gap-2">
              {["Crossref", "OpenAlex", "Semantic Scholar"].map((s) => (
                <span
                  key={s}
                  className="rounded-full bg-secondary px-2.5 py-1 text-[0.6875rem] font-semibold text-secondary-foreground"
                >
                  {s}
                </span>
              ))}
              <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-border px-2.5 py-1 text-[0.6875rem] font-semibold text-muted-foreground">
                Google Scholar <ExternalLink className="h-2.5 w-2.5" />
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Seven gaps */}
      <section className="mt-14">
        <p className="t-caption">Taksonomi</p>
        <h2 className="t-h2 mt-2">Tujuh tipe celah penelitian</h2>
        <p className="mt-2 max-w-[620px] text-[0.875rem] text-muted-foreground">
          Mengikuti taksonomi Miles (2017) yang dipakai luas dalam penulisan proposal dan tinjauan
          literatur. GapLens menilai ketujuhnya untuk setiap judul.
        </p>
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {GAP_TYPES.map((g, i) => (
            <div
              key={g.id}
              className="flex gap-3.5 rounded-[18px] bg-card p-5 shadow-[0_10px_30px_rgba(30,29,59,0.04)]"
            >
              <span className="t-mono mt-0.5 text-[0.6875rem] font-semibold text-primary">
                {String(i + 1).padStart(2, "0")}
              </span>
              <div>
                <h3 className="text-[0.875rem] font-bold">{g.label}</h3>
                <p className="mt-1 text-[0.8125rem] leading-relaxed text-muted-foreground">{g.description}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="mt-14 overflow-hidden rounded-[24px] bg-primary px-8 py-12 text-center text-primary-foreground sm:px-12">
        <Sparkles className="mx-auto h-6 w-6 opacity-80" aria-hidden />
        <h2 className="mt-4 text-[1.5rem] font-extrabold tracking-tight sm:text-[1.75rem]">
          Judul yang baik dimulai dari celah yang jelas.
        </h2>
        <p className="mx-auto mt-3 max-w-[520px] text-[0.875rem] leading-relaxed text-primary-foreground/80">
          Uji beberapa calon judul, bandingkan skornya, lalu pilih yang paling kuat sebelum menulis
          proposal.
        </p>
        <Link
          to={cta}
          className="focus-ring mt-6 inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-[0.875rem] font-semibold text-primary transition-opacity hover:opacity-90"
        >
          Mulai analisis
          <ArrowRight className="h-4 w-4" />
        </Link>
      </section>
    </AppShell>
  );
}
