import { useState } from "react";
import { Link, useLocation } from "wouter";
import { Plus, Search, Trash2, ArrowUpRight, FileSearch, AlertTriangle } from "lucide-react";
import AppShell from "@/components/AppShell";
import { trpc } from "@/_core/trpc";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { VERDICT_LABEL, SOURCE_LABEL, type SourceName } from "@shared/gaplens";
import { cn } from "@/lib/utils";

const VERDICT_TONE: Record<string, string> = {
  "sangat-kuat": "border-mint/35 bg-mint/10 text-mint",
  kuat: "border-primary/30 bg-primary/10 text-primary",
  cukup: "border-amber/35 bg-amber/10 text-amber",
  lemah: "border-brick/35 bg-brick/10 text-brick",
};

const FILTERS = [
  { id: "all", label: "Semua" },
  { id: "sangat-kuat", label: "Sangat kuat" },
  { id: "kuat", label: "Kuat" },
  { id: "cukup", label: "Cukup" },
  { id: "lemah", label: "Lemah" },
];

export default function Dashboard() {
  const [, navigate] = useLocation();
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

  return (
    <AppShell wide>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="t-caption">Pustaka</p>
          <h1 className="t-h2 mt-2">Analisis saya</h1>
          <p className="mt-1.5 text-[0.875rem] text-muted-foreground">
            {list.isLoading ? "Memuat…" : `${rows.length} analisis tersimpan`}
          </p>
        </div>
        <Link
          to="/analisis/baru"
          className="focus-ring inline-flex h-10 items-center gap-2 rounded-[10px] bg-primary px-4 text-[0.8125rem] font-medium text-primary-foreground transition-opacity hover:opacity-90"
        >
          <Plus className="h-4 w-4" />
          Analisis baru
        </Link>
      </div>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari judul…"
            className="h-10 pl-9"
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
                "focus-ring rounded-full border px-3 py-1.5 text-[0.75rem] font-medium transition-colors",
                verdict === f.id
                  ? "border-primary/40 bg-accent text-accent-foreground"
                  : "border-border text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-6">
        {list.isLoading && (
          <div className="space-y-2.5">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-[86px] animate-pulse rounded-[13px] border border-border bg-muted/50" />
            ))}
          </div>
        )}

        {list.isError && (
          <div className="rounded-[13px] border border-brick/30 bg-brick/[0.06] p-5">
            <p className="flex items-center gap-2 text-[0.875rem] font-medium text-brick">
              <AlertTriangle className="h-4 w-4" /> Gagal memuat pustaka
            </p>
            <p className="mt-1 text-[0.8125rem] text-muted-foreground">{list.error.message}</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={() => list.refetch()}>
              Coba lagi
            </Button>
          </div>
        )}

        {!list.isLoading && !list.isError && rows.length === 0 && (
          <div className="paper-card flex flex-col items-center px-6 py-14 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-[13px] bg-accent text-accent-foreground">
              <FileSearch className="h-5 w-5" />
            </span>
            <h2 className="t-h3 mt-4">
              {search || verdict !== "all" ? "Tidak ada yang cocok" : "Belum ada analisis"}
            </h2>
            <p className="mt-2 max-w-[380px] text-[0.8125rem] leading-relaxed text-muted-foreground">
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
                className="focus-ring mt-5 inline-flex h-10 items-center gap-2 rounded-[10px] bg-primary px-4 text-[0.8125rem] font-medium text-primary-foreground transition-opacity hover:opacity-90"
              >
                <Plus className="h-4 w-4" /> Analisis judul pertama
              </Link>
            )}
          </div>
        )}

        {rows.length > 0 && (
          <ul className="space-y-2.5">
            {rows.map((r) => (
              <li key={r.id} className="paper-card group relative overflow-hidden">
                <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-5">
                  <button
                    type="button"
                    onClick={() => navigate(`/analisis/${r.id}`)}
                    className="focus-ring flex-1 rounded-md text-left"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          "rounded-full border px-2 py-0.5 text-[0.6875rem] font-medium",
                          VERDICT_TONE[r.verdict] ?? "border-border text-muted-foreground",
                        )}
                      >
                        {VERDICT_LABEL[r.verdict] ?? r.verdict}
                      </span>
                      <span className="t-mono text-[0.6875rem] text-muted-foreground">
                        {new Date(r.createdAt).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })}
                      </span>
                      {r.scoreBasis === "heuristic-only" && (
                        <span className="rounded-full border border-amber/35 bg-amber/10 px-2 py-0.5 text-[0.625rem] font-medium text-amber">
                          tanpa bibliometrik
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-[0.9375rem] font-medium leading-snug group-hover:text-primary">
                      {r.title}
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.75rem] text-muted-foreground">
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
                      <p className="t-mono text-[1.375rem] font-medium leading-none">{r.opportunityScore}</p>
                      <p className="mt-0.5 text-[0.625rem] uppercase tracking-[0.08em] text-muted-foreground">skor</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate(`/analisis/${r.id}`)}
                      aria-label="Buka laporan"
                      className="focus-ring inline-flex h-9 w-9 items-center justify-center rounded-[9px] border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    >
                      <ArrowUpRight className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmId(r.id)}
                      aria-label="Hapus analisis"
                      className="focus-ring inline-flex h-9 w-9 items-center justify-center rounded-[9px] border border-border text-muted-foreground transition-colors hover:border-brick/40 hover:bg-brick/10 hover:text-brick"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {confirmId === r.id && (
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-brick/[0.05] px-4 py-3">
                    <p className="text-[0.8125rem]">Hapus analisis ini secara permanen?</p>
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
