import { SOURCE_COLOR, SOURCE_LABEL, type SourceName, type TrendPoint } from "@shared/gaplens";

const W = 340;
const H = 150;
const PAD = { top: 12, right: 10, bottom: 22, left: 38 };

/**
 * Small multiples, one panel per source, each with its OWN y-scale.
 *
 * A single shared axis was tried first and is wrong here: Crossref reports
 * ~153,000 hits for a year where OpenAlex reports ~549, because the two indices
 * have different coverage and different query semantics. Drawing them on one
 * axis flattens OpenAlex to a line on the floor, and taking their median
 * produces a number that describes neither index. Separate panels with separate
 * scales show each source's own shape honestly; the counts themselves are
 * reported as separate numbers elsewhere and never summed.
 */
export default function TrendChart({ points }: { points: TrendPoint[] }) {
  const series: Array<{ key: "crossref" | "openalex"; source: SourceName }> = [
    { key: "crossref", source: "crossref" },
    { key: "openalex", source: "openalex" },
  ];

  const available = series.filter((s) => points.some((p) => typeof p[s.key] === "number"));

  if (available.length === 0) {
    return (
      <div className="flex h-[150px] items-center justify-center rounded-[11px] border border-dashed border-border px-4 text-center text-[0.8125rem] text-muted-foreground">
        Tidak ada data tren per tahun dari sumber yang tersedia.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        {available.map(({ key, source }) => {
          const vals = points.map((p) => p[key]).filter((v): v is number => typeof v === "number");
          const max = Math.max(...vals, 1);
          const innerW = W - PAD.left - PAD.right;
          const innerH = H - PAD.top - PAD.bottom;
          const x = (i: number) => PAD.left + (points.length === 1 ? innerW / 2 : (i / (points.length - 1)) * innerW);
          const y = (v: number) => PAD.top + innerH - (v / max) * innerH;

          let d = "";
          let open = false;
          points.forEach((p, i) => {
            const v = p[key];
            if (typeof v === "number") {
              d += `${open ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
              open = true;
            } else {
              open = false;
            }
          });

          const last = [...points].reverse().find((p) => typeof p[key] === "number");

          return (
            <div key={key} className="rounded-[11px] border border-border bg-card p-3">
              <div className="flex items-baseline justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[0.75rem] font-medium">
                  <span className="h-2 w-2 rounded-full" style={{ background: SOURCE_COLOR[source] }} />
                  {SOURCE_LABEL[source]}
                </span>
                <span className="t-mono text-[0.6875rem] text-muted-foreground">
                  {last && typeof last[key] === "number" ? `${(last[key] as number).toLocaleString("id-ID")} · ${last.year}` : "—"}
                </span>
              </div>

              <svg viewBox={`0 0 ${W} ${H}`} className="mt-1 h-[150px] w-full" role="img" aria-label={`Tren publikasi ${SOURCE_LABEL[source]} per tahun`}>
                {[0, 0.5, 1].map((f) => {
                  const t = Math.round(max * f);
                  return (
                    <g key={f}>
                      <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke="currentColor" strokeOpacity={0.1} />
                      <text x={PAD.left - 6} y={y(t) + 3} textAnchor="end" fontSize={8.5} fill="currentColor" opacity={0.5} className="t-mono">
                        {t >= 1000 ? `${Math.round(t / 1000)}k` : t}
                      </text>
                    </g>
                  );
                })}

                {points.map((p, i) =>
                  i === 0 || i === points.length - 1 || i === Math.floor(points.length / 2) ? (
                    <text key={p.year} x={x(i)} y={H - 6} textAnchor="middle" fontSize={8.5} fill="currentColor" opacity={0.5} className="t-mono">
                      {p.year}
                    </text>
                  ) : null,
                )}

                <path d={d} fill="none" stroke={SOURCE_COLOR[source]} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                {points.map((p, i) =>
                  typeof p[key] === "number" ? <circle key={p.year} cx={x(i)} cy={y(p[key] as number)} r={2.2} fill={SOURCE_COLOR[source]} /> : null,
                )}
              </svg>
            </div>
          );
        })}
      </div>

      <p className="text-[0.6875rem] leading-relaxed text-muted-foreground">
        Setiap panel memakai skala vertikalnya sendiri. Kedua indeks punya cakupan dan semantik kueri
        berbeda — Crossref di sini ±100× lebih besar dari OpenAlex — sehingga menggabungkannya dalam satu
        sumbu (atau mengambil mediannya) akan menghasilkan angka yang tidak menggambarkan keduanya.
        Semantic Scholar tidak menyediakan agregat per tahun, jadi tidak masuk grafik.
      </p>
    </div>
  );
}
