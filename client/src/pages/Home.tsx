import { Link } from "wouter";
import { ArrowRight, Search, Layers, GitBranch, Quote, ShieldCheck, ExternalLink } from "lucide-react";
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

export default function Home() {
  const { user } = useAuth();
  const cta = user ? "/analisis/baru" : "/signup";

  return (
    <AppShell wide>
      {/* Hero */}
      <section className="relative overflow-hidden rounded-[20px] border border-border bg-card px-6 py-12 sm:px-12 sm:py-16">
        <div className="grain pointer-events-none absolute inset-0 opacity-[0.35]" aria-hidden />
        <div className="relative max-w-[720px]">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-2.5 py-1 text-[0.6875rem] font-medium uppercase tracking-[0.1em] text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-mint" />
            Crossref · OpenAlex · Semantic Scholar
          </span>

          <h1 className="t-display mt-5">
            Temukan celah penelitian
            <br />
            sebelum orang lain menemukannya.
          </h1>

          <p className="t-body mt-5 max-w-[560px] text-muted-foreground">
            Masukkan topik atau calon judul skripsi, tesis, atau artikel. GapLens memetakan tujuh tipe
            celah penelitian, merumuskan pertanyaan penelitian, dan menyiapkan strategi pencarian
            literatur — didukung data bibliometrik nyata dari tiga indeks terbuka.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              to={cta}
              className="focus-ring inline-flex h-11 items-center gap-2 rounded-[11px] bg-primary px-5 text-[0.875rem] font-medium text-primary-foreground transition-opacity hover:opacity-90"
            >
              Analisis judul saya
              <ArrowRight className="h-4 w-4" />
            </Link>
            {!user && (
              <Link
                to="/login"
                className="focus-ring inline-flex h-11 items-center rounded-[11px] border border-border px-5 text-[0.875rem] font-medium transition-colors hover:bg-muted"
              >
                Sudah punya akun
              </Link>
            )}
          </div>

          <p className="mt-6 flex items-start gap-2 text-[0.75rem] leading-relaxed text-muted-foreground">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
            <span>
              Skor gap bersifat <strong className="font-medium text-foreground">heuristik</strong> berbasis
              taksonomi Miles (2017) — bukan systematic review. Setiap angka bibliometrik membawa label
              sumbernya, dan sumber yang gagal dinyatakan gagal.
            </span>
          </p>
        </div>
      </section>

      {/* How it works */}
      <section className="mt-14">
        <p className="t-caption">Cara kerja</p>
        <h2 className="t-h2 mt-2">Tiga langkah, satu laporan.</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {STEPS.map(({ n, title, body, Icon }) => (
            <div key={n} className="paper-card p-5">
              <div className="flex items-center justify-between">
                <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-accent text-accent-foreground">
                  <Icon className="h-4 w-4" />
                </span>
                <span className="t-mono text-[0.75rem] text-muted-foreground">{n}</span>
              </div>
              <h3 className="t-h3 mt-4">{title}</h3>
              <p className="mt-2 text-[0.8125rem] leading-relaxed text-muted-foreground">{body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Sample output */}
      <section className="mt-14 grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
        <div className="paper-card p-6">
          <div className="flex items-center justify-between">
            <p className="t-caption">Contoh keluaran</p>
            <span className="rounded-full border border-border px-2 py-0.5 text-[0.625rem] uppercase tracking-[0.1em] text-muted-foreground">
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
                  <span className="text-[0.8125rem]">{g.label}</span>
                  <span className="t-mono text-[0.75rem] text-muted-foreground">{g.score}</span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-foreground/10">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${g.score}%`,
                      background: g.score >= 70 ? "var(--mint)" : g.score >= 50 ? "var(--primary)" : "var(--amber)",
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          <div className="paper-card p-6">
            <p className="t-caption">Pertanyaan penelitian kandidat</p>
            <p className="mt-3 text-[0.9375rem] leading-relaxed">
              “Bagaimana mekanisme gamifikasi memengaruhi keterlibatan mahasiswa — apakah motivasi
              intrinsik memediasi, dan apakah efeknya berbeda pada mahasiswa tahun pertama?”
            </p>
            <p className="mt-3 text-[0.75rem] text-muted-foreground">
              Tertaut ke <span className="font-medium text-foreground">Knowledge Gap</span> · contoh
            </p>
          </div>

          <div className="paper-card p-6">
            <p className="t-caption">String pencarian</p>
            <pre className="t-mono mt-3 overflow-x-auto rounded-[9px] bg-muted px-3 py-2.5 text-[0.75rem] leading-relaxed">
              "gamifikasi" AND "keterlibatan" AND "pembelajaran daring"
            </pre>
            <div className="mt-3 flex flex-wrap gap-2">
              {["Crossref", "OpenAlex", "Semantic Scholar"].map((s) => (
                <span key={s} className="rounded-full border border-border px-2 py-0.5 text-[0.6875rem] text-muted-foreground">
                  {s}
                </span>
              ))}
              <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-border px-2 py-0.5 text-[0.6875rem] text-muted-foreground">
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
            <div key={g.id} className="flex gap-3 rounded-[12px] border border-border bg-card p-4">
              <span className="t-mono mt-0.5 text-[0.6875rem] text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>
              <div>
                <h3 className="text-[0.875rem] font-semibold">{g.label}</h3>
                <p className="mt-1 text-[0.8125rem] leading-relaxed text-muted-foreground">{g.description}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="mt-14 rounded-[18px] border border-border bg-card p-8 text-center sm:p-12">
        <Quote className="mx-auto h-5 w-5 text-muted-foreground" aria-hidden />
        <h2 className="t-h2 mt-4">Judul yang baik dimulai dari celah yang jelas.</h2>
        <p className="mx-auto mt-3 max-w-[520px] text-[0.875rem] text-muted-foreground">
          Uji beberapa calon judul, bandingkan skornya, lalu pilih yang paling kuat sebelum menulis
          proposal.
        </p>
        <Link
          to={cta}
          className="focus-ring mt-6 inline-flex h-11 items-center gap-2 rounded-[11px] bg-primary px-5 text-[0.875rem] font-medium text-primary-foreground transition-opacity hover:opacity-90"
        >
          Mulai analisis
          <ArrowRight className="h-4 w-4" />
        </Link>
      </section>
    </AppShell>
  );
}
