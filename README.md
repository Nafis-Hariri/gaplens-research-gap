# GapLens — Temukan Celah Penelitian

**Coba langsung: [gaplens.fly.dev](https://gaplens.fly.dev)**

GapLens membantu peneliti (skripsi, tesis, disertasi, artikel jurnal) menemukan
celah penelitian dari sebuah judul: mengambil **bibliometrik nyata** dari tiga
sumber terbuka (Crossref, OpenAlex, Semantic Scholar), lalu menilai judul itu
terhadap **tujuh tipe celah penelitian** (taksonomi Miles 2017), dan merumuskan
pertanyaan penelitian, string pencarian, sudut kebaruan, rencana metodologi,
serta risiko yang menyertainya — lengkap dengan skor peluang (0–100) dan
verdict: *lemah / cukup / kuat / sangat kuat*.

> **Disclaimer:** skor gap bersifat **heuristik**, bukan systematic review.
> Setiap laporan menyatakan sendiri basis skornya (`full` = ≥2 sumber
> bibliometrik menjawab, `heuristic-only` = struktur judul saja). Google
> Scholar hanya tautan keluar — tidak pernah dipanggil sebagai data.

## Fitur

- **7 tipe celah dinilai** — Population, Empirical, Methodological, Knowledge,
  Theoretical, Evidence, Practical–Knowledge Conflict — masing-masing dengan
  skor, pendorong (driver) poin, dan cara menutup celahnya.
- **Bibliometrik tiga sumber** — jumlah publikasi per sumber + rentang min–maks
  (dijelaskan eksplisit "bukan jumlah gabungan"), tren per tahun 1990–sekarang,
  pertumbuhan 5 tahun, jurnal teratas, karya terbaru dengan DOI.
- **Blok sitasi dari OpenAlex saja** — median sitasi, persentase tanpa sitasi,
  karya ter-sitasi, persentil; jika OpenAlex gagal, blok itu ditampilkan kosong
  beserta alasannya, tidak digantikan sumber lain.
- **Cross-check Semantic Scholar** — berapa DOI yang bisa dikonfirmasi dan
  seberapa dekat hitungan sitasinya terhadap OpenAlex (tidak menggantikan,
  hanya konfirmasi).
- **Rumusan siap pakai** — PICOS hasil ekstraksi judul, research questions
  (masing-masing terikat ke satu tipe celah), search strings, novelty angles,
  rencana metode, dan daftar risiko + mitigasinya.
- **Akun & dashboard** — signup/login email+password (bcryptjs, session cookie
  jose), analisis tersimpan per pemilik (owner-scoped), pencarian & filter
  verdict.
- **Integritas data dijaga kode** — sumber gagal tidak pernah membatalkan
  laporan (status per sumber ditampilkan); tidak ada angka yang direka; respons
  pihak ketiga di-cache 24 jam; rate-limit Crossref dihormati (gap 1,2 s).

## Stack

| Lapisan | Teknologi |
|---|---|
| Client | React 19, Vite 8, Tailwind CSS 4, shadcn/ui, wouter, TanStack Query |
| API | Hono 4 + tRPC 11 (superjson), zod 4 |
| DB | PostgreSQL + Drizzle ORM (migrasi di `drizzle/migrations/`) |
| Auth | bcryptjs + jose (session cookie), provider `local`/`none`/`sso` |
| Test | Vitest 4 (16 file, 166 test) · TypeScript 7 `tsc --noEmit` |
| Build | esbuild (server bundle) + Vite (SPA) · Dockerfile multi-stage (Node 22, non-root) |
| Package manager | pnpm 11 (`corepack`), Node ≥ 20.19 |

## Struktur

```
client/src/pages/        UI: Home, Login, Signup, Dashboard, NewAnalysis, AnalysisReport
client/src/components/   AppShell, ScoreArc, SourcePanel, TrendChart, ui/*
client/src/_core/        SDK frontend (jangan diedit)
server/routers.ts        surface tRPC: auth + analyses
server/db.ts             query Drizzle, owner-scoped
server/services/         bibliometrics.ts (3 sumber), gapEngine.ts (heuristic v2.0.0), doi.ts
server/_core/            SDK backend (jangan diedit)
shared/gaplens.ts        tipe + konstanta bersama (field, jenis riset, 7 gap, verdict)
drizzle/schema.ts        tabel: users, files, analyses, source_cache
AGENT.md                 panduan arsitektur & aturan kontribusi repo ini
```

## Menjalankan lokal

Prasyarat: Node ≥ 20.19, pnpm 11 (`corepack enable`), PostgreSQL yang bisa
diakses.

```bash
corepack enable
pnpm install --frozen-lockfile

cp .env.example .env          # isi DATABASE_URL dan JWT_SECRET
pnpm db:migrate               # terapkan migrasi Drizzle

pnpm dev                      # API :3001 + web :3000 (HMR), proxy /trpc otomatis
```

Buka http://localhost:3000 → daftar akun → New Analysis → masukkan judul,
bidang, jenis riset → laporan muncul di Dashboard.

Production:

```bash
pnpm build        # vite build -> dist/public ; esbuild -> dist/index.js
pnpm start        # satu proses Hono di $PORT (default 3000) melayani SPA + API
```

Ada `Dockerfile` multi-stage (build SPA + bundle server → image slim non-root)
untuk Cloud Run / host container mana pun.

## Variabel lingkungan

| Nama | Wajib | Default | Keterangan |
|---|---|---|---|
| `DATABASE_URL` | ya | — | Connection string Postgres (Neon juga didukung) |
| `JWT_SECRET` | ya | — | Secret penandatangan session cookie |
| `DB_DRIVER` | tidak | `tcp` | `tcp` (pool node-postgres) atau `http` (Neon serverless) |
| `DB_POOL_MAX` | tidak | `5` | Maks koneksi pool (driver `tcp` saja) |
| `PORT` / `API_PORT` | tidak | `3000` / `3001` | Port web / API dev |
| `AUTH_PROVIDER` | tidak | `local` | `local` (email+password), `none`, `sso` |
| `CONTACT_EMAIL` | tidak | `gaplens@example.org` | User-Agent / polite pool Crossref & OpenAlex |
| `OPENALEX_API_KEY` | tidak | — | Naikkan kuota OpenAlex |
| `SEMANTIC_SCHOLAR_API_KEY` | tidak | — | Naikkan kuota Semantic Scholar |
| `APP_BASE_URL` | tidak | `http://localhost:3000` | Basis URL tautan verifikasi email (wajib diisi domain publik) |
| `REQUIRE_EMAIL_VERIFICATION` | tidak | `0` | `1` = analisis hanya bisa dibuat setelah email terverifikasi |
| `RESEND_API_KEY` | tidak | — | Pengiriman email verifikasi (Resend); tanpa ini tautan dicetak ke log server |
| `MAIL_FROM` | tidak | `GapLens <onboarding@resend.dev>` | Alamat pengirim email verifikasi |

Tanpa kunci API apa pun aplikasi tetap berjalan — semua sumber dipanggil
anonim dan statusnya per sumber dilaporkan di laporan.

## Skrip

| Perintah | Fungsi |
|---|---|
| `pnpm dev` | API (tsx watch) + web (Vite) bersamaan |
| `pnpm build` | Build SPA + bundle server → `dist/` |
| `pnpm start` | Jalankan server produksi (`node dist/index.js`) |
| `pnpm test` | Vitest (166 test di 16 file) |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm db:generate` / `db:migrate` | Generate / terapkan migrasi Drizzle |

## Status

- `pnpm typecheck`: lulus, 0 error.
- `pnpm test`: 164/166 lulus; 2 kegagalan di `server/_core/db.test.ts` hanya
  muncul saat suite penuh berjalan paralel dan lulus 4/4 saat dijalankan
  sendiri — flaky karena state test saling bocor, bukan bug logika (perlu
  isolasi pool vitest).

## Lisensi

Belum ada file LICENSE — semua hak dilindungi sampai ditambahkan.