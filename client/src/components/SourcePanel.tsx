import { Check, AlertTriangle, X, Minus, Clock, Database } from "lucide-react";
import {
  SOURCE_LABEL,
  formatCount,
  type Bibliometrics,
  type SourceName,
  type SourceState,
  type SourceStatus,
} from "@shared/gaplens";
import { cn } from "@/lib/utils";

const STATE_META: Record<SourceState, { label: string; tone: "ok" | "warn" | "bad" | "off"; Icon: typeof Check }> = {
  ok: { label: "ok", tone: "ok", Icon: Check },
  partial: { label: "parsial", tone: "warn", Icon: AlertTriangle },
  timeout: { label: "timeout", tone: "warn", Icon: Clock },
  rate_limited: { label: "kuota/limit", tone: "warn", Icon: AlertTriangle },
  forbidden: { label: "kunci ditolak", tone: "bad", Icon: X },
  error: { label: "galat sumber", tone: "bad", Icon: X },
  not_configured: { label: "belum dikonfigurasi", tone: "off", Icon: Minus },
};

const TONE_CLASS = {
  ok: "border-mint/35 bg-mint/10 text-mint",
  warn: "border-amber/35 bg-amber/10 text-amber",
  bad: "border-brick/35 bg-brick/10 text-brick",
  off: "border-border bg-muted text-muted-foreground",
} as const;

function Chip({ status, count }: { status: SourceStatus; count: number | null }) {
  const meta = STATE_META[status.state];
  const { Icon } = meta;
  return (
    <div
      className={cn(
        "flex flex-col gap-1.5 rounded-[11px] border px-3 py-2.5",
        TONE_CLASS[meta.tone],
      )}
      title={status.message ?? undefined}
    >
      <div className="flex items-center gap-1.5">
        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
        <span className="text-[0.8125rem] font-semibold text-foreground">{SOURCE_LABEL[status.source]}</span>
        <span className="ml-auto text-[0.6875rem] font-medium uppercase tracking-wide">{meta.label}</span>
      </div>
      <div className="flex items-baseline gap-1.5 text-[0.75rem] text-muted-foreground">
        <span className="t-mono text-[0.9375rem] font-medium text-foreground">{formatCount(count)}</span>
        <span>hit</span>
        <span className="opacity-40">·</span>
        <span className="t-mono">{status.cached ? "cache" : `${(status.latencyMs / 1000).toFixed(1)} s`}</span>
        {status.httpStatus && status.state !== "ok" && (
          <>
            <span className="opacity-40">·</span>
            <span className="t-mono">HTTP {status.httpStatus}</span>
          </>
        )}
      </div>
    </div>
  );
}

export function SourceChips({ bib }: { bib: Bibliometrics }) {
  return (
    <div className="grid gap-2 sm:grid-cols-3">
      {bib.status.map((s) => (
        <Chip key={s.source} status={s} count={bib.counts[s.source]} />
      ))}
    </div>
  );
}

export function CountCards({ bib }: { bib: Bibliometrics }) {
  const rows: Array<{ source: SourceName; value: number | null }> = [
    { source: "crossref", value: bib.counts.crossref },
    { source: "openalex", value: bib.counts.openalex },
    { source: "semanticscholar", value: bib.counts.semanticscholar },
  ];
  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-3">
        {rows.map((r) => (
          <div key={r.source} className="rounded-[11px] border border-border bg-card px-3.5 py-3">
            <p className="t-caption text-[0.625rem]">{SOURCE_LABEL[r.source]}</p>
            <p className="t-mono mt-1 text-[1.375rem] font-medium leading-none">
              {r.value === null ? <span className="text-muted-foreground">—</span> : r.value.toLocaleString("id-ID")}
            </p>
            <p className="mt-1 text-[0.6875rem] text-muted-foreground">
              {r.source === "crossref" ? "estimasi relevansi" : "publikasi"}
            </p>
          </div>
        ))}
      </div>
      {bib.countRange && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-[10px] border border-dashed border-border bg-muted/40 px-3 py-2 text-[0.75rem]">
          <span className="font-medium">Kisaran antar sumber:</span>
          <span className="t-mono">
            {bib.countRange.min.toLocaleString("id-ID")} – {bib.countRange.max.toLocaleString("id-ID")}
          </span>
          <span className="text-muted-foreground">
            — bukan penjumlahan; ketiga indeks saling tumpang tindih.
          </span>
        </div>
      )}
    </div>
  );
}

export function FailureBanner({ bib }: { bib: Bibliometrics }) {
  const failed = bib.status.filter((s) => s.state !== "ok" && s.state !== "partial");
  if (failed.length === 0) return null;

  const allFailed = bib.sourcesUsed.length === 0;

  if (allFailed) {
    return (
      <div className="rounded-[12px] border border-brick/35 bg-brick/[0.06] p-4">
        <div className="flex items-start gap-2.5">
          <X className="mt-0.5 h-4 w-4 shrink-0 text-brick" aria-hidden />
          <div className="space-y-2">
            <p className="text-[0.9375rem] font-semibold">Data bibliometrik tidak tersedia</p>
            <p className="text-[0.8125rem] text-muted-foreground">
              Tidak ada sumber yang menjawab pada percobaan ini. Analisis gap di bawah tetap dijalankan,
              tetapi <strong className="font-medium text-foreground">tidak didukung data literatur</strong> —
              skor dihitung murni dari struktur judul.
            </p>
            <ul className="space-y-1 pt-1">
              {bib.status.map((s) => (
                <li key={s.source} className="flex flex-wrap items-baseline gap-1.5 text-[0.75rem]">
                  <span className="font-medium">{SOURCE_LABEL[s.source]}</span>
                  <span className="rounded bg-muted px-1.5 py-0.5 text-[0.6875rem] uppercase tracking-wide text-muted-foreground">
                    {STATE_META[s.state].label}
                  </span>
                  {s.message && <span className="text-muted-foreground">{s.message}</span>}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-[12px] border border-amber/35 bg-amber/[0.07] p-3.5">
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber" aria-hidden />
        <div className="space-y-1">
          <p className="text-[0.8125rem] font-medium">
            {failed.length} dari 3 sumber tidak menyumbang data
            {bib.sourcesUsed.length === 1 && " — komponen bibliometrik dikeluarkan dari skor"}
          </p>
          <ul className="space-y-0.5">
            {failed.map((s) => (
              <li key={s.source} className="text-[0.75rem] text-muted-foreground">
                <span className="font-medium text-foreground">{SOURCE_LABEL[s.source]}</span>{" "}
                ({STATE_META[s.state].label}){s.message ? ` — ${s.message}` : ""}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

export function DataNotes({ bib }: { bib: Bibliometrics }) {
  if (!bib.notes.length) return null;
  return (
    <ul className="space-y-1.5">
      {bib.notes.map((n, i) => (
        <li key={i} className="flex gap-2 text-[0.75rem] leading-relaxed text-muted-foreground">
          <Database className="mt-0.5 h-3 w-3 shrink-0 opacity-60" aria-hidden />
          <span>{n}</span>
        </li>
      ))}
    </ul>
  );
}
