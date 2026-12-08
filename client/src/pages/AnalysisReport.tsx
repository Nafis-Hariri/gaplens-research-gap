import { useMemo, useState } from "react";
import { Link, useParams } from "wouter";
import {
  ArrowLeft, Printer, Copy, Check, Trash2, RefreshCw, ExternalLink, AlertTriangle,
  Quote, FlaskConical, Target, ListChecks, ShieldAlert, BookOpen, Loader2, Search,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import ScoreArc, { ScoreBar } from "@/components/ScoreArc";
import TrendChart from "@/components/TrendChart";
import { SourceChips, CountCards, FailureBanner, DataNotes } from "@/components/SourcePanel";
import { trpc } from "@/_core/trpc";
import { Button } from "@/components/ui/button";
import {
  VERDICT_LABEL, SOURCE_LABEL, formatCount,
  type AnalysisResult, type Bibliometrics, type SourceName,
} from "@shared/gaplens";
import { cn } from "@/lib/utils";

function Section({
  id, eyebrow, title, icon: Icon, children, className,
}: {
  id?: string;
  eyebrow: string;
  title: string;
  icon: typeof Target;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section id={id} className={cn("print-break mt-10", className)}>
      <div className="flex items-center gap-2">
        <Icon className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
        <p className="t-caption">{eyebrow}</p>
      </div>
      <h2 className="t-h2 mt-1.5">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function CopyButton({ text, label = "Salin" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1600);
        } catch {
          setDone(false);
        }
      }}
      className="focus-ring no-print inline-flex h-7 items-center gap-1.5 rounded-[7px] border border-border px-2 text-[0.6875rem] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
    >
      {done ? <Check className="h-3 w-3 text-mint" /> : <Copy className="h-3 w-3" />}
      {done ? "Tersalin" : label}
    </button>
  );
}

function scholarUrl(q: string) {
  return `https://scholar.google.com/scholar?q=${encodeURIComponent(q)}`;
}
function crossrefUrl(q: string) {
  return `https://search.crossref.org/?q=${encodeURIComponent(q)}`;
}
function openalexUrl(q: string) {
  return `https://openalex.org/works?search=${encodeURIComponent(q)}`;
}
function s2Url(q: string) {
  return `https://www.semanticscholar.org/search?q=${encodeURIComponent(q)}`;
}

export default function AnalysisReport() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const utils = trpc.useUtils();
  const [copied, setCopied] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const query = trpc.analyses.get.useQuery({ id }, { enabled: !!id, retry: false });
  const remove = trpc.analyses.remove.useMutation({ onSuccess: () => utils.analyses.list.invalidate() });

  const row = query.data;
  const result = row?.result as AnalysisResult | undefined;
  const bib = row?.bibliometrics as Bibliometrics | undefined;

  const summary = useMemo(() => {
    if (!row || !result) return "";
    const lines = [
      `GapLens — ${row.title}`,
      `${row.field} · ${row.researchType} · skor peluang ${row.opportunityScore}/100 (${VERDICT_LABEL[row.verdict] ?? row.verdict})`,
      "",
      "Celah terkuat:",
      ...[...result.gaps].sort((a, b) => b.score - a.score).slice(0, 3).map((g) => `- ${g.label}: ${g.score}`),
      "",
      "Pertanyaan penelitian:",
      ...result.questions.map((q, i) => `${i + 1}. ${q.question}`),
      "",
      "String pencarian:",
      ...result.searchStrings.map((s) => `- ${s.label}: ${s.query}`),
      "",
      "Catatan: skor bersifat heuristik (taksonomi Miles 2017), bukan systematic review.",
    ];
    return lines.join("\n");
  }, [row, result]);

  if (query.isLoading) {
    return (
      <AppShell wide>
        <div className="flex items-center gap-2 py-20 text-[0.875rem] text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Memuat laporan…
        </div>
      </AppShell>
    );
  }

  if (query.isError || !row || !result || !bib) {
    return (
      <AppShell wide>
        <div className="paper-card mx-auto mt-10 max-w-[520px] p-8 text-center">
          <AlertTriangle className="mx-auto h-6 w-6 text-amber" />
          <h1 className="t-h3 mt-3">Laporan tidak ditemukan</h1>
          <p className="mt-2 text-[0.8125rem] text-muted-foreground">
            Analisis ini tidak ada, atau milik akun lain. Setiap laporan hanya bisa dibuka oleh pemiliknya.
          </p>
          <Link
            to="/dashboard"
            className="focus-ring mt-5 inline-flex h-10 items-center gap-2 rounded-[10px] bg-primary px-4 text-[0.8125rem] font-medium text-primary-foreground"
          >
            <ArrowLeft className="h-4 w-4" /> Kembali ke pustaka
          </Link>
        </div>
      </AppShell>
    );
  }

  const sortedGaps = [...result.gaps].sort((a, b) => b.score - a.score);
  const topGap = sortedGaps[0];
  const detectedCount = result.picos.filter((p) => p.detected).length;
  const growth = bib.growth5y?.median;

  return (
    <AppShell wide>
      {/* Header */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/dashboard"
          className="focus-ring inline-flex items-center gap-1.5 rounded-md text-[0.8125rem] text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Pustaka
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" /> Cetak / PDF
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(summary);
                setCopied(true);
                setTimeout(() => setCopied(false), 1800);
              } catch {
                setCopied(false);
              }
            }}
          >
            {copied ? <Check className="h-3.5 w-3.5 text-mint" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Tersalin" : "Salin ringkasan"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5 text-brick hover:bg-brick/10"
            onClick={() => setConfirmDelete(true)}
          >
            <Trash2 className="h-3.5 w-3.5" /> Hapus
          </Button>
        </div>
      </div>

      {confirmDelete && (
        <div className="no-print mt-3 flex flex-wrap items-center justify-between gap-3 rounded-[11px] border border-brick/30 bg-brick/[0.06] px-4 py-3">
          <p className="text-[0.8125rem]">Hapus analisis ini secara permanen?</p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setConfirmDelete(false)}>
              Batal
            </Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={remove.isPending}
              onClick={async () => {
                await remove.mutateAsync({ id: row.id });
                window.location.href = "/dashboard";
              }}
            >
              {remove.isPending ? "Menghapus…" : "Hapus permanen"}
            </Button>
          </div>
        </div>
      )}

      {/* Title block */}
      <header className="mt-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-border px-2 py-0.5 text-[0.6875rem] font-medium text-muted-foreground">
            {row.field}
          </span>
          <span className="rounded-full border border-border px-2 py-0.5 text-[0.6875rem] capitalize text-muted-foreground">
            {row.researchType.replace("-", " ")}
          </span>
          <span className="t-mono text-[0.6875rem] text-muted-foreground">
            {new Date(row.createdAt).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}
          </span>
        </div>
        <h1 className="t-display mt-3 text-[clamp(1.75rem,3.4vw,2.5rem)] leading-[1.15]">{row.title}</h1>
        {row.scopeNote && (
          <p className="mt-2 max-w-[720px] text-[0.8125rem] text-muted-foreground">
            <span className="font-medium text-foreground">Konteks:</span> {row.scopeNote}
          </p>
        )}
      </header>

      {/* Score */}
      <section className="paper-card mt-6 overflow-hidden">
        <div className="grid gap-6 p-6 sm:grid-cols-[auto_1fr] sm:items-center">
          <div className="flex flex-col items-center gap-2">
            <ScoreArc score={row.opportunityScore} label="peluang" />
            <span
              className={cn(
                "rounded-full border px-2.5 py-0.5 text-[0.6875rem] font-medium",
                row.verdict === "sangat-kuat" && "border-mint/35 bg-mint/10 text-mint",
                row.verdict === "kuat" && "border-primary/30 bg-primary/10 text-primary",
                row.verdict === "cukup" && "border-amber/35 bg-amber/10 text-amber",
                row.verdict === "lemah" && "border-brick/35 bg-brick/10 text-brick",
              )}
            >
              {VERDICT_LABEL[row.verdict] ?? row.verdict}
            </span>
          </div>

          <div>
            <div className="space-y-2">
              {result.verdictSentences.map((s, i) => (
                <p key={i} className={cn("leading-relaxed", i === 0 ? "text-[0.9375rem]" : "text-[0.8125rem] text-muted-foreground")}>
                  {s}
                </p>
              ))}
            </div>

            {row.scoreBasis === "heuristic-only" && (
              <p className="mt-3 flex items-start gap-2 rounded-[9px] border border-amber/35 bg-amber/[0.07] px-3 py-2 text-[0.75rem] leading-relaxed text-amber">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Skor dihitung tanpa komponen bibliometrik karena hanya {bib.sourcesUsed.length} sumber data
                yang tersedia. Komponen itu dikeluarkan, bukan diisi nol.
              </p>
            )}

            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-4 sm:grid-cols-4">
              <div>
                <p className="t-caption text-[0.625rem]">Celah terkuat</p>
                <p className="mt-1 text-[0.8125rem] font-medium">{topGap.short}</p>
                <p className="t-mono text-[0.6875rem] text-muted-foreground">{topGap.score}/100</p>
              </div>
              <div>
                <p className="t-caption text-[0.625rem]">PICOS terdeteksi</p>
                <p className="t-mono mt-1 text-[0.8125rem] font-medium">{detectedCount}/5</p>
                <p className="text-[0.6875rem] text-muted-foreground">komponen</p>
              </div>
              <div>
                <p className="t-caption text-[0.625rem]">Sumber data</p>
                <p className="t-mono mt-1 text-[0.8125rem] font-medium">{bib.sourcesUsed.length}/3</p>
                <p className="text-[0.6875rem] text-muted-foreground">menjawab</p>
              </div>
              <div>
                <p className="t-caption text-[0.625rem]">Pertumbuhan 5 th</p>
                <p className="t-mono mt-1 text-[0.8125rem] font-medium">
                  {growth === null || growth === undefined ? "—" : `${growth > 0 ? "+" : ""}${Math.round(growth * 100)}%`}
                </p>
                <p className="text-[0.6875rem] text-muted-foreground">
                  {growth === null || growth === undefined ? "data tak memadai" : "per sumber"}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* PICOS */}
      <Section eyebrow="Dekomposisi" title="Struktur judul (PICOS)" icon={Target}>
        <div className="paper-card overflow-hidden">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-border bg-muted/40">
                <th className="px-4 py-2.5 text-[0.6875rem] font-medium uppercase tracking-[0.08em] text-muted-foreground">Komponen</th>
                <th className="px-4 py-2.5 text-[0.6875rem] font-medium uppercase tracking-[0.08em] text-muted-foreground">Terdeteksi</th>
                <th className="hidden px-4 py-2.5 text-[0.6875rem] font-medium uppercase tracking-[0.08em] text-muted-foreground sm:table-cell">Yang perlu dilengkapi</th>
              </tr>
            </thead>
            <tbody>
              {result.picos.map((p) => (
                <tr key={p.key} className="border-b border-border last:border-0">
                  <td className="px-4 py-3 align-top">
                    <p className="text-[0.8125rem] font-medium">{p.label}</p>
                  </td>
                  <td className="px-4 py-3 align-top">
                    {p.detected ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-mint/35 bg-mint/10 px-2 py-0.5 text-[0.75rem] text-mint">
                        <Check className="h-3 w-3" /> {p.value}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber/35 bg-amber/10 px-2 py-0.5 text-[0.75rem] text-amber">
                        <AlertTriangle className="h-3 w-3" /> belum dinyatakan
                      </span>
                    )}
                  </td>
                  <td className="hidden px-4 py-3 align-top text-[0.75rem] leading-relaxed text-muted-foreground sm:table-cell">
                    {p.hint}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[0.75rem] text-muted-foreground">
          Komponen yang belum dinyatakan bukan kesalahan — tetapi judul yang menyebut populasi dan outcome
          biasanya lebih mudah dipertahankan di sidang.
        </p>
      </Section>

      {/* Seven gaps */}
      <Section eyebrow="Taksonomi Miles (2017)" title="Peta tujuh celah penelitian" icon={FlaskConical}>
        <div className="grid gap-3 md:grid-cols-2">
          {sortedGaps.map((g) => (
            <article key={g.id} className="paper-card flex flex-col p-4">
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-[0.875rem] font-semibold leading-snug">{g.label}</h3>
                <span className="t-mono shrink-0 text-[0.9375rem] font-medium">{g.score}</span>
              </div>
              <div className="mt-2">
                <ScoreBar score={g.score} />
              </div>

              <p className="mt-3 text-[0.8125rem] leading-relaxed text-muted-foreground">{g.basis}</p>

              <div className="mt-3 space-y-1">
                <p className="t-caption text-[0.625rem]">Pendorong skor</p>
                {g.drivers.map((d, i) => (
                  <div key={i} className="flex items-baseline justify-between gap-2 text-[0.75rem]">
                    <span className="text-muted-foreground">{d.label}</span>
                    <span className={cn("t-mono shrink-0", d.points > 0 ? "text-foreground" : "text-mint")}>
                      {d.points > 0 ? `+${d.points}` : d.points}
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-3 rounded-[9px] border border-dashed border-border bg-muted/40 px-3 py-2">
                <p className="t-caption text-[0.625rem]">Cara menutupnya</p>
                <p className="mt-1 text-[0.75rem] leading-relaxed">{g.howToClose}</p>
              </div>
            </article>
          ))}
        </div>
      </Section>

      {/* Questions */}
      <Section eyebrow="Rumusan" title="Pertanyaan penelitian kandidat" icon={ListChecks}>
        <ol className="space-y-2.5">
          {result.questions.map((q, i) => (
            <li key={i} className="paper-card flex gap-3 p-4">
              <span className="t-mono mt-0.5 shrink-0 text-[0.75rem] text-muted-foreground">
                {String(i + 1).padStart(2, "0")}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[0.875rem] leading-relaxed">{q.question}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-border px-2 py-0.5 text-[0.625rem] font-medium text-muted-foreground">
                    {q.gapLabel}
                  </span>
                  <CopyButton text={q.question} label="Salin" />
                </div>
              </div>
            </li>
          ))}
        </ol>
      </Section>

      {/* Novelty */}
      <Section eyebrow="Sudut pandang" title="Alternatif kebaruan" icon={Quote}>
        <div className="grid gap-3 sm:grid-cols-2">
          {result.noveltyAngles.map((n, i) => (
            <div key={i} className="rounded-[12px] border border-border bg-card p-4">
              <h3 className="text-[0.8125rem] font-semibold">{n.title}</h3>
              <p className="mt-1.5 text-[0.8125rem] leading-relaxed text-muted-foreground">{n.detail}</p>
            </div>
          ))}
        </div>
      </Section>

      {/* Search strategy */}
      <Section eyebrow="Strategi literatur" title="String pencarian & sumber" icon={Search}>
        <div className="space-y-2.5">
          {result.searchStrings.map((s, i) => (
            <div key={i} className="paper-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[0.8125rem] font-medium">{s.label}</p>
                <CopyButton text={s.query} label="Salin string" />
              </div>
              <pre className="t-mono mt-2 overflow-x-auto rounded-[9px] bg-muted px-3 py-2.5 text-[0.75rem] leading-relaxed">
                {s.query}
              </pre>
              <p className="mt-1.5 text-[0.6875rem] text-muted-foreground">{s.note}</p>
            </div>
          ))}
        </div>

        <div className="mt-4 rounded-[12px] border border-border bg-card p-4">
          <p className="t-caption text-[0.625rem]">Buka di sumber</p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {[
              { label: "Crossref", url: crossrefUrl(result.searchStrings[0].query) },
              { label: "OpenAlex", url: openalexUrl(result.searchStrings[0].query) },
              { label: "Semantic Scholar", url: s2Url(result.searchStrings[0].query) },
            ].map((l) => (
              <a
                key={l.label}
                href={l.url}
                target="_blank"
                rel="noopener noreferrer"
                className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-border px-2.5 text-[0.75rem] font-medium transition-colors hover:bg-muted"
              >
                {l.label} <ExternalLink className="h-3 w-3" />
              </a>
            ))}
            <a
              href={scholarUrl(result.searchStrings[0].query)}
              target="_blank"
              rel="noopener noreferrer"
              className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-dashed border-border px-2.5 text-[0.75rem] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              Google Scholar <ExternalLink className="h-3 w-3" />
            </a>
          </div>
          <p className="mt-2 text-[0.6875rem] leading-relaxed text-muted-foreground">
            Google Scholar hanya tautan keluar untuk verifikasi manual — tidak dihitung dalam laporan dan
            tidak diambil datanya.
          </p>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="t-caption text-[0.625rem]">Kata kunci alternatif</span>
          {result.keywords.map((k) => (
            <span key={k} className="t-mono rounded-full border border-border px-2 py-0.5 text-[0.6875rem] text-muted-foreground">
              {k}
            </span>
          ))}
        </div>
      </Section>

      {/* Bibliometrics */}
      <Section eyebrow="Data literatur" title="Bibliometrik tiga sumber" icon={BookOpen}>
        <div className="space-y-4">
          <SourceChips bib={bib} />
          <FailureBanner bib={bib} />

          {bib.sourcesUsed.length > 0 && (
            <>
              <div className="paper-card p-4">
                <p className="t-caption text-[0.625rem]">Hitungan publikasi per sumber</p>
                <div className="mt-3">
                  <CountCards bib={bib} />
                </div>
              </div>

              <div className="paper-card p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="t-caption text-[0.625rem]">Tren publikasi per tahun</p>
                  {growth !== null && growth !== undefined && (
                    <p className="text-[0.75rem] text-muted-foreground">
                      Pertumbuhan 5 tahun:{" "}
                      <span className="t-mono font-medium text-foreground">
                        {growth > 0 ? "+" : ""}
                        {Math.round(growth * 100)}%
                      </span>
                    </p>
                  )}
                </div>
                <div className="mt-3">
                  <TrendChart points={bib.trend} />
                </div>
              </div>

              {/* Citations — OpenAlex only */}
              <div className="paper-card p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="t-caption text-[0.625rem]">Sitasi — hanya OpenAlex</p>
                  <span className="rounded-full border border-border px-2 py-0.5 text-[0.625rem] text-muted-foreground">
                    {bib.citations.available ? `${bib.citations.sampleSize} publikasi teratas` : "tidak tersedia"}
                  </span>
                </div>

                {bib.citations.available ? (
                  <div className="mt-3 grid gap-3 sm:grid-cols-3">
                    <div className="rounded-[10px] border border-border px-3 py-2.5">
                      <p className="text-[0.6875rem] text-muted-foreground">Median sitasi</p>
                      <p className="t-mono mt-0.5 text-[1.125rem] font-medium">{bib.citations.medianCitations}</p>
                    </div>
                    <div className="rounded-[10px] border border-border px-3 py-2.5">
                      <p className="text-[0.6875rem] text-muted-foreground">Tanpa sitasi</p>
                      <p className="t-mono mt-0.5 text-[1.125rem] font-medium">{bib.citations.pctUncited}%</p>
                    </div>
                    <div className="rounded-[10px] border border-border px-3 py-2.5">
                      <p className="text-[0.6875rem] text-muted-foreground">Persentil bidang</p>
                      <p className="t-mono mt-0.5 text-[1.125rem] font-medium">
                        {bib.citations.percentile === null ? "—" : `P${bib.citations.percentile}`}
                      </p>
                    </div>
                    {bib.citations.topCited && (
                      <div className="sm:col-span-3 rounded-[10px] border border-border bg-muted/40 px-3 py-2.5">
                        <p className="text-[0.6875rem] text-muted-foreground">Paling banyak dikutip</p>
                        <p className="mt-0.5 break-words text-[0.8125rem] leading-snug">{bib.citations.topCited.title}</p>
                        <p className="mt-1 flex flex-wrap items-center gap-2 text-[0.6875rem] text-muted-foreground">
                          <span className="t-mono">{bib.citations.topCited.citations} sitasi</span>
                          {bib.citations.topCited.doi && (
                            <a
                              href={`https://doi.org/${bib.citations.topCited.doi}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="t-mono underline-offset-2 hover:underline"
                            >
                              {bib.citations.topCited.doi}
                            </a>
                          )}
                        </p>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="mt-2 text-[0.8125rem] leading-relaxed text-muted-foreground">
                    {bib.citations.reason}
                  </p>
                )}
              </div>

              {/* Semantic Scholar cross-check */}
              <div className="paper-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="t-caption text-[0.625rem]">Konfirmasi silang — Semantic Scholar</p>
                  <span className="rounded-full border border-border px-2 py-0.5 text-[0.625rem] text-muted-foreground">
                    {bib.crossCheck.available
                      ? `${bib.crossCheck.matched}/${bib.crossCheck.checked} DOI dikenali`
                      : "tidak tersedia"}
                  </span>
                </div>

                {bib.crossCheck.available ? (
                  <>
                    <div className="mt-3 grid gap-3 sm:grid-cols-3">
                      <div className="rounded-[10px] border border-border px-3 py-2.5">
                        <p className="text-[0.6875rem] text-muted-foreground">DOI dikenali</p>
                        <p className="t-mono mt-0.5 text-[1.125rem] font-medium">
                          {bib.crossCheck.matched}
                          <span className="text-[0.8125rem] text-muted-foreground">/{bib.crossCheck.checked}</span>
                        </p>
                      </div>
                      <div className="rounded-[10px] border border-border px-3 py-2.5">
                        <p className="text-[0.6875rem] text-muted-foreground">Sitasi sepakat (≤20%)</p>
                        <p className="t-mono mt-0.5 text-[1.125rem] font-medium">
                          {bib.crossCheck.agreementPct === null ? "—" : `${bib.crossCheck.agreementPct}%`}
                        </p>
                      </div>
                      <div className="rounded-[10px] border border-border px-3 py-2.5">
                        <p className="text-[0.6875rem] text-muted-foreground">Abstrak tersedia</p>
                        <p className="t-mono mt-0.5 text-[1.125rem] font-medium">{bib.crossCheck.abstracts}</p>
                      </div>
                    </div>
                    <p className="mt-2.5 text-[0.75rem] leading-relaxed text-muted-foreground">
                      {bib.crossCheck.note} Angka sitasi yang dipakai di laporan tetap dari OpenAlex —
                      konfirmasi ini hanya menunjukkan apakah indeks kedua mengenali paper yang sama.
                    </p>
                  </>
                ) : (
                  <p className="mt-2 text-[0.8125rem] leading-relaxed text-muted-foreground">
                    {bib.crossCheck.note}
                  </p>
                )}
              </div>

              {/* Journals */}
              {bib.journals.length > 0 && (
                <div className="paper-card p-4">
                  <p className="t-caption text-[0.625rem]">Jurnal / prosiding teratas</p>
                  <ul className="mt-2.5 divide-y divide-border">
                    {bib.journals.map((j) => (
                      <li key={j.name} className="flex items-start justify-between gap-3 py-2 first:pt-0 last:pb-0">
                        <div className="min-w-0 flex-1">
                          <p className="break-words text-[0.8125rem] leading-snug">{j.name}</p>
                          <div className="mt-0.5 flex flex-wrap gap-1">
                            {j.sources.map((s) => (
                              <span key={s} className="rounded border border-border px-1.5 py-px text-[0.5625rem] uppercase tracking-wide text-muted-foreground">
                                {SOURCE_LABEL[s as SourceName]}
                              </span>
                            ))}
                          </div>
                        </div>
                        <span className="t-mono shrink-0 text-[0.75rem] text-muted-foreground">{formatCount(j.count)}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-[0.6875rem] text-muted-foreground">
                    Peringkat memakai hitungan tertinggi antar sumber — tidak dijumlahkan.
                  </p>
                </div>
              )}

              {/* Recent */}
              {bib.recent.length > 0 && (
                <div className="paper-card p-4">
                  <p className="t-caption text-[0.625rem]">Publikasi terbaru</p>
                  <ul className="mt-2.5 divide-y divide-border">
                    {bib.recent.map((r, i) => (
                      <li key={`${r.doi ?? r.title}-${i}`} className="py-2.5 first:pt-0 last:pb-0">
                        <p className="break-words text-[0.8125rem] leading-snug">{r.title}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.6875rem] text-muted-foreground">
                          {r.year && <span className="t-mono">{r.year}</span>}
                          {r.venue && (
                            <>
                              <span className="opacity-40">·</span>
                              <span className="min-w-0 break-words">{r.venue}</span>
                            </>
                          )}
                          {r.citations !== null && (
                            <>
                              <span className="opacity-40">·</span>
                              <span className="t-mono">{r.citations} sitasi</span>
                            </>
                          )}
                          {r.doi ? (
                            <>
                              <span className="opacity-40">·</span>
                              <a
                                href={`https://doi.org/${r.doi}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="t-mono underline-offset-2 hover:underline"
                              >
                                DOI
                              </a>
                            </>
                          ) : (
                            <>
                              <span className="opacity-40">·</span>
                              <span className="italic">tanpa DOI</span>
                            </>
                          )}
                          <span className="ml-auto flex gap-1">
                            {r.sources.map((s) => (
                              <span key={s} className="rounded border border-border px-1.5 py-px text-[0.5625rem] uppercase tracking-wide">
                                {SOURCE_LABEL[s as SourceName]}
                              </span>
                            ))}
                          </span>
                        </div>
                        {r.abstract && (
                          <details className="group mt-1.5">
                            <summary className="cursor-pointer list-none text-[0.6875rem] text-muted-foreground underline-offset-2 hover:underline">
                              Abstrak (Semantic Scholar)
                            </summary>
                            <p className="mt-1.5 break-words rounded-[8px] border border-border bg-muted/40 px-2.5 py-2 text-[0.75rem] leading-relaxed text-muted-foreground">
                              {r.abstract.length > 700 ? `${r.abstract.slice(0, 700)}…` : r.abstract}
                            </p>
                          </details>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}

          <div className="rounded-[11px] border border-border bg-muted/40 p-3.5">
            <DataNotes bib={bib} />
            <p className="mt-2 text-[0.6875rem] leading-relaxed text-muted-foreground">
              Diambil {new Date(bib.fetchedAt).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })} dari{" "}
              {bib.sourcesUsed.length ? bib.sourcesUsed.map((s) => SOURCE_LABEL[s]).join(", ") : "tidak ada sumber"}.
              Google Scholar tidak dihitung — tautan verifikasi manual ada di bagian strategi pencarian.
            </p>
          </div>
        </div>
      </Section>

      {/* Methods */}
      <Section eyebrow="Rancangan" title="Metodologi yang disarankan" icon={FlaskConical}>
        <div className="paper-card divide-y divide-border">
          {[
            { k: "Desain", v: result.methods.design },
            { k: "Pendekatan", v: result.methods.approach },
            { k: "Sampling", v: result.methods.sampling },
            { k: "Ukuran sampel", v: result.methods.sampleSize },
            { k: "Instrumen", v: result.methods.instruments },
            { k: "Analisis", v: result.methods.analysis },
          ].map((m) => (
            <div key={m.k} className="grid gap-1 px-4 py-3 sm:grid-cols-[130px_1fr] sm:gap-4">
              <p className="text-[0.75rem] font-medium text-muted-foreground">{m.k}</p>
              <p className="text-[0.8125rem] leading-relaxed">{m.v}</p>
            </div>
          ))}
        </div>
      </Section>

      {/* Risks */}
      <Section eyebrow="Kewaspadaan" title="Risiko & mitigasi" icon={ShieldAlert}>
        <div className="space-y-2.5">
          {result.risks.map((r, i) => (
            <div key={i} className="paper-card p-4">
              <p className="flex items-start gap-2 text-[0.8125rem] font-medium">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber" />
                {r.risk}
              </p>
              <p className="mt-1.5 pl-5.5 text-[0.8125rem] leading-relaxed text-muted-foreground">
                <span className="font-medium text-foreground">Mitigasi: </span>
                {r.mitigation}
              </p>
            </div>
          ))}
        </div>
      </Section>

      {/* Methodological note */}
      <section className="mt-10 rounded-[13px] border border-border bg-muted/40 p-5">
        <p className="t-caption text-[0.625rem]">Catatan metodologis</p>
        <div className="mt-2 space-y-2 text-[0.75rem] leading-relaxed text-muted-foreground">
          <p>
            Skor celah dan skor peluang di laporan ini bersifat <strong className="font-medium text-foreground">heuristik</strong>.
            Mesin menilai struktur judul (komponen PICOS yang dinyatakan atau tidak) dan indikator bibliometrik,
            lalu memetakannya ke taksonomi tujuh celah Miles (2017). Ini <strong className="font-medium text-foreground">bukan</strong> systematic
            review, bukan meta-analisis, dan bukan bukti bahwa celah tersebut benar-benar belum diteliti.
          </p>
          <p>
            Hitungan publikasi dari Crossref, OpenAlex, dan Semantic Scholar ditampilkan terpisah dan tidak
            dijumlahkan, karena ketiga indeks saling tumpang tindih. Data sitasi hanya berasal dari OpenAlex.
            Sumber yang gagal dinyatakan gagal — tidak ada angka pengganti.
          </p>
          <p>
            Sebelum memakai hasil ini di proposal, verifikasi manual tetap wajib: buka string pencarian di
            bagian strategi literatur, baca 10–15 studi terdekat, dan tunjukkan secara eksplisit bagaimana
            penelitianmu berbeda.
          </p>
          <p className="t-mono text-[0.6875rem]">
            Mesin v{row.engineVersion} · {bib.sourcesUsed.length}/3 sumber · basis skor: {row.scoreBasis}
          </p>
        </div>
      </section>

      <div className="no-print mt-8 flex flex-wrap items-center gap-2 border-t border-border pt-5">
        <Link
          to="/analisis/baru"
          className="focus-ring inline-flex h-10 items-center gap-2 rounded-[10px] bg-primary px-4 text-[0.8125rem] font-medium text-primary-foreground transition-opacity hover:opacity-90"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Analisis judul lain
        </Link>
        <Link
          to="/dashboard"
          className="focus-ring inline-flex h-10 items-center rounded-[10px] border border-border px-4 text-[0.8125rem] font-medium transition-colors hover:bg-muted"
        >
          Kembali ke pustaka
        </Link>
      </div>
    </AppShell>
  );
}
