import { useState } from "react";
import { Link, useLocation } from "wouter";
import { Plus, Search, Trash2, ArrowUpRight, FileSearch, AlertTriangle, Sparkles } from "lucide-react";
import AppShell from "@/components/AppShell";
import { trpc } from "@/_core/trpc";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/_core/useAuth";
import { VERDICT_LABEL, SOURCE_LABEL, type SourceName } from "@shared/gaplens";
import { cn } from "@/lib/utils";

const VERDICT_TONE: Record<string, string> = {
  "sangat-kuat": "bg-mint/15 text-mint",
  kuat: "bg-primary/12 text-primary",
  cukup: "bg-amber/15 text-amber",
  lemah: "bg-coral/18 text-brick",
};

const FILTERS = [
  { id: "all", label: "Semua" },
  { id: "sangat-kuat", label: "Sangat kuat" },
  { id: "kuat", label: "Kuat" },
  { id: "cukup", label: "Cukup" },
  { id: "lemah", label: "Lemah" },
];

function greeting() {
  const h = new Date().getHours();
  if (h < 11) return "Selamat pagi";
  if (h < 15) return "Selamat siang";
  if (h < 19) return "Selamat sore";
  return "Selamat malam";
}

export default function Dashboard() {
  const [, navigate] = useLocation();
  const { user } = useAuth();
  const utils = trpc.useUtils();
  const [search, setSearch] = useState("");
  const [verdict, setVerdict] = useState("all");
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const list = trpc.analyses.list.useQuery({ search: search || undefined, verdict });
  const remove = trpc.analyses.remove.useMutation({
    onSuccess: () => {
      utils.analyses.list.invalidate();
      setConfirmId(null);
    },
  });

  const rows = list.data ?? [];
  const avgScore = rows.length
    ? Math.round(rows.reduce((sum, r) => sum + r.opportunityScore, 0) / rows.length)
    : 0;
  const strongCount = rows.filter((r) => r.verdict === "sangat-kuat" || r.verdict === "kuat").length;
  const firstName = (user?.name ?? user?.email ?? "").split(/[\s@]/)[0];

  return (
    <AppShell wide>
      {/* Greeting + CTA */}
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div>
          <p className="t-caption">Pustaka</p>
          <h1 className="mt-2 text-[1.75rem] font-extrabold leading-tight tracking-tight sm:text-[2rem]">
            {greeting()}
            {firstName ? `, ${firstName}` : ""}.
          </h1>
          <p className="mt-1.5 text-[0.875rem] text-muted-foreground">
            {list.isLoading ? "Memuat pustaka…" : `${rows.length} analisis tersimpan. Lanjutkan risetmu.`}
          </p>
        </div>
        <Link
          to="/analisis/baru"
          className="focus-ring inline-flex h-11 items-center gap-2 rounded-full bg-primary px-5 text-[0.8125rem] font-semibold text-primary-foreground shadow-[0_12px_28px_-14px_rgba(106,98,232,0.9)] transition-opacity hover:opacity-90"
        >
          <Plus className="h-4 w-4" />
          Analisis baru
        </Link>
      </div>

      {/* Stat widgets */}
      <div className="mt-7 grid gap-4 sm:grid-cols-3">
        <div className="paper-card p-5">
          <p className="t-caption text-[0.6875rem]">Total analisis</p>
          <p className="mt-2 text-[1.75rem] font-extrabold leading-none tracking-tight">{rows.length}</p>
          <p className="mt-1.5 text-[0.75rem] text-muted-foreground">judul yang sudah dipetakan</p>
        </div>
        <div className="paper-card p-5">
          <p className="t-caption text-[0.6875rem]">Rata-rata skor peluang</p>
          <div className="mt-2 flex items-end gap-2">
            <p className="text-[1.75rem] font-extrabold leading-none tracking-tight">{avgScore}</p>
            <span className="mb-0.5 text-[0.75rem] text-muted-foreground">/100</span>
          </div>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-700"
              style={{ width: `${avgScore}%` }}
            />
          </div>
        </div>
        <div className="paper-card p-5">
          <p className="t-caption text-[0.6875rem]">Berpotensi kuat</p>
          <div className="mt-2 flex items-baseline gap-2">
            <p className="text-[1.75rem] font-extrabold leading-none tracking-tight">{strongCount}</p>
            <span className="rounded-full bg-mint/15 px-2 py-0.5 text-[0.6875rem] font-semibold text-mint">
              kuat
            </span>
          </div>
          <p className="mt-1.5 text-[0.75rem] text-muted-foreground">prioritaskan yang ini</p>
        </div>
      </div>

      {/* Search + filters */}
      <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari judul analisis…"
            className="h-11 pl-11"
            aria-label="Cari judul analisis"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setVerdict(f.id)}
              className={cn(
                "focus-ring rounded-full px-3.5 py-2 text-[0.75rem] font-semibold transition-colors",
                verdict === f.id
                  ? "bg-foreground text-background"
                  : "bg-card text-muted-foreground shadow-[0_6px_18px_rgba(30,29,59,0.04)] hover:text-foreground",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-6">
        {list.isLoading && (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-[92px] animate-pulse rounded-[20px] bg-card shadow-[0_10px_30px_rgba(30,29,59,0.04)]"
              />
            ))}
          </div>
        )}

        {list.isError && (
          <div className="rounded-[20px] bg-coral/12 p-6">
            <p className="flex items-center gap-2 text-[0.875rem] font-semibold text-brick">
              <AlertTriangle className="h-4 w-4" /> Gagal memuat pustaka
            </p>
            <p className="mt-1 text-[0.8125rem] text-muted-foreground">{list.error.message}</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={() => list.refetch()}>
              Coba lagi
            </Button>
          </div>
        )}

        {!list.isLoading && !list.isError && rows.length === 0 && (
          <div className="paper-card flex flex-col items-center px-6 py-16 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-[18px] bg-secondary text-primary">
              <FileSearch className="h-6 w-6" />
            </span>
            <h2 className="t-h3 mt-5">
              {search || verdict !== "all" ? "Tidak ada yang cocok" : "Belum ada analisis"}
            </h2>
            <p className="mt-2 max-w-[400px] text-[0.8125rem] leading-relaxed text-muted-foreground">
              {search || verdict !== "all"
                ? "Coba kata kunci lain atau ubah filter verdikt."
                : "Masukkan calon judul penelitian pertamamu. GapLens akan memetakan tujuh tipe celah dan mengambil data bibliometrik dari tiga sumber."}
            </p>
            {search || verdict !== "all" ? (
              <Button
                variant="outline"
                size="sm"
                className="mt-4"
                onClick={() => {
                  setSearch("");
                  setVerdict("all");
                }}
              >
                Hapus filter
              </Button>
            ) : (
              <Link
                to="/analisis/baru"
                className="focus-ring mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-primary px-5 text-[0.8125rem] font-semibold text-primary-foreground"
              >
                <Sparkles className="h-4 w-4" /> Analisis judul pertama
              </Link>
            )}
          </div>
        )}

        {rows.length > 0 && (
          <ul className="space-y-3">
            {rows.map((r) => (
              <li
                key={r.id}
                className="paper-card group relative overflow-hidden transition-shadow hover:shadow-[0_16px_38px_rgba(30,29,59,0.09)]"
              >
                <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:gap-5">
                  <button
                    type="button"
                    onClick={() => navigate(`/analisis/${r.id}`)}
                    className="focus-ring flex-1 rounded-xl text-left"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-1 text-[0.6875rem] font-semibold",
                          VERDICT_TONE[r.verdict] ?? "bg-muted text-muted-foreground",
                        )}
                      >
                        {VERDICT_LABEL[r.verdict] ?? r.verdict}
                      </span>
                      <span className="t-mono text-[0.6875rem] text-muted-foreground">
                        {new Date(r.createdAt).toLocaleDateString("id-ID", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </span>
                      {r.scoreBasis === "heuristic-only" && (
                        <span className="rounded-full bg-amber/15 px-2.5 py-1 text-[0.625rem] font-semibold text-amber">
                          tanpa bibliometrik
                        </span>
                      )}
                    </div>
                    <p className="mt-2 line-clamp-2 text-[0.9375rem] font-semibold leading-snug group-hover:text-primary">
                      {r.title}
                    </p>
                    <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.75rem] text-muted-foreground">
                      <span>{r.field}</span>
                      <span className="opacity-40">·</span>
                      <span className="capitalize">{r.researchType.replace("-", " ")}</span>
                      <span className="opacity-40">·</span>
                      <span className="t-mono">
                        {(r.sourcesUsed as SourceName[]).map((s) => SOURCE_LABEL[s]).join(", ") || "0 sumber"}
                      </span>
                    </p>
                  </button>

                  <div className="flex items-center gap-3 sm:gap-4">
                    <div className="text-right">
                      <p className="t-mono text-[1.5rem] font-bold leading-none">{r.opportunityScore}</p>
                      <p className="mt-1 text-[0.625rem] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                        skor
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate(`/analisis/${r.id}`)}
                      aria-label="Buka laporan"
                      className="focus-ring inline-flex h-10 w-10 items-center justify-center rounded-full bg-muted text-muted-foreground transition-colors hover:bg-secondary hover:text-primary"
                    >
                      <ArrowUpRight className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmId(r.id)}
                      aria-label="Hapus analisis"
                      className="focus-ring inline-flex h-10 w-10 items-center justify-center rounded-full bg-muted text-muted-foreground transition-colors hover:bg-coral/20 hover:text-brick"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {confirmId === r.id && (
                  <div className="flex flex-wrap items-center justify-between gap-3 bg-coral/10 px-5 py-3">
                    <p className="text-[0.8125rem] font-medium">Hapus analisis ini secara permanen?</p>
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" onClick={() => setConfirmId(null)}>
                        Batal
                      </Button>
                      <Button
                        variant="destructive"
                        size="sm"
                        disabled={remove.isPending}
                        onClick={() => remove.mutate({ id: r.id })}
                      >
                        {remove.isPending ? "Menghapus…" : "Hapus"}
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </AppShell>
  );
}
