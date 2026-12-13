import { useState, type FormEvent } from "react";
import { useLocation } from "wouter";
import { Loader2, Sparkles, Info, AlertTriangle } from "lucide-react";
import AppShell from "@/components/AppShell";
import { trpc } from "@/_core/trpc";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { FIELDS, RESEARCH_TYPES } from "@shared/gaplens";
import { cn } from "@/lib/utils";

const EXAMPLES = [
  "Pengaruh gamifikasi terhadap keterlibatan mahasiswa dalam pembelajaran daring",
  "Efektivitas telemedicine terhadap kepatuhan pasien hipertensi di daerah pedesaan",
  "Peran literasi digital sebagai moderator dalam hubungan work from home dan kinerja karyawan",
];

export default function NewAnalysis() {
  const [, navigate] = useLocation();
  const [title, setTitle] = useState("");
  const [field, setField] = useState<string>(FIELDS[0]);
  const [researchType, setResearchType] = useState<string>("skripsi");
  const [scopeNote, setScopeNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  const create = trpc.analyses.create.useMutation({
    onSuccess: (res) => navigate(`/analisis/${res.id}`),
    onError: (e) => setError(e.message),
  });

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (title.trim().length < 3) {
      setError("Judul minimal 3 karakter.");
      return;
    }
    await create.mutateAsync({
      title: title.trim(),
      field,
      researchType,
      scopeNote: scopeNote.trim() || undefined,
    });
  }

  const busy = create.isPending;

  return (
    <AppShell>
      <div className="mx-auto max-w-[720px]">
        <p className="t-caption">Analisis baru</p>
        <h1 className="t-h2 mt-2">Calon judul penelitianmu</h1>
        <p className="mt-2 text-[0.875rem] leading-relaxed text-muted-foreground">
          Tulis judul apa adanya. Belum harus sempurna. GapLens akan menunjukkan komponen mana yang
          belum dinyatakan, karena itu sendiri sudah penanda kelemahan judul.
        </p>

        <form onSubmit={onSubmit} className="paper-card mt-6 space-y-6 p-6">
          <div className="space-y-2">
            <Label htmlFor="title">Judul atau topik</Label>
            <textarea
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              rows={3}
              maxLength={300}
              required
              placeholder="Contoh: Pengaruh gamifikasi terhadap keterlibatan mahasiswa dalam pembelajaran daring"
              className="focus-ring w-full resize-none rounded-[16px] border border-transparent bg-muted/70 px-4 py-3 text-[0.9375rem] leading-relaxed placeholder:text-muted-foreground/70 focus-visible:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            />
            <div className="flex items-center justify-between">
              <p className="text-[0.75rem] text-muted-foreground">3–300 karakter.</p>
              <p className="t-mono text-[0.6875rem] text-muted-foreground">{title.length}/300</p>
            </div>
            {title.length === 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {EXAMPLES.map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    onClick={() => setTitle(ex)}
                    className="focus-ring max-w-full truncate rounded-full border border-dashed border-border px-2.5 py-1 text-[0.6875rem] text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
                  >
                    {ex.length > 52 ? `${ex.slice(0, 52)}…` : ex}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="field">Bidang ilmu</Label>
            <select
              id="field"
              value={field}
              onChange={(e) => setField(e.target.value)}
              className="focus-ring h-11 w-full rounded-[14px] border border-transparent bg-muted/70 px-4 text-[0.875rem] focus-visible:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              {FIELDS.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <Label>Jenis penelitian</Label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {RESEARCH_TYPES.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setResearchType(r.id)}
                  className={cn(
                    "focus-ring rounded-[14px] px-3 py-3 text-[0.8125rem] font-semibold transition-colors",
                    researchType === r.id
                      ? "bg-primary text-primary-foreground shadow-[0_10px_22px_-14px_rgba(106,98,232,0.9)]"
                      : "bg-muted text-muted-foreground hover:bg-secondary hover:text-secondary-foreground",
                  )}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="scope">Catatan konteks (opsional)</Label>
            <Input
              id="scope"
              value={scopeNote}
              onChange={(e) => setScopeNote(e.target.value)}
              maxLength={600}
              placeholder="Mis. mahasiswa semester 1–4 di satu universitas swasta di Surabaya"
              className="h-10"
            />
            <p className="text-[0.75rem] text-muted-foreground">
              Populasi, lokasi, atau batasan yang sudah kamu bayangkan. Membantu menilai celah populasi
              dan celah praktik.
            </p>
          </div>

          {error && (
            <p role="alert" className="flex items-start gap-2 rounded-[9px] border border-brick/30 bg-brick/[0.07] px-3 py-2.5 text-[0.8125rem] text-brick">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3 border-t border-border pt-5">
            <Button type="submit" className="h-10 gap-2 px-5" disabled={busy}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {busy ? "Menganalisis…" : "Analisis gap"}
            </Button>
            <p className="text-[0.75rem] text-muted-foreground">
              {busy ? "Menghubungi tiga sumber data, biasanya 3–15 detik." : "Biasanya 3–15 detik."}
            </p>
          </div>
        </form>

        <div className="mt-5 flex items-start gap-2.5 rounded-[12px] border border-border bg-muted/40 p-4">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          <p className="text-[0.75rem] leading-relaxed text-muted-foreground">
            Data bibliometrik diambil langsung dari Crossref, OpenAlex, dan Semantic Scholar. Bila salah
            satu sumber gagal, laporan tetap dibuat dan menyebutkan sumber mana yang absen. Tidak ada
            angka yang dikarang. Google Scholar hanya disediakan sebagai tautan verifikasi manual.
          </p>
        </div>
      </div>
    </AppShell>
  );
}
