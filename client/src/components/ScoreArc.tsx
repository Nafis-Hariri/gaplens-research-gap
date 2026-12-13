import { cn } from "@/lib/utils";

export default function ScoreArc({
  score,
  size = 132,
  label,
  className,
}: {
  score: number;
  size?: number;
  label?: string;
  className?: string;
}) {
  const stroke = 9;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, score)) / 100;
  const color = score >= 80 ? "var(--mint)" : score >= 60 ? "var(--primary)" : score >= 40 ? "var(--amber)" : "var(--brick)";

  return (
    <div className={cn("relative inline-flex items-center justify-center", className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeOpacity={0.1} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${c * pct} ${c}`}
          style={{ transition: "stroke-dasharray 700ms cubic-bezier(.2,.8,.2,1)" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="t-mono text-[1.85rem] font-bold leading-none">{score}</span>
        {label && <span className="mt-1.5 text-[0.625rem] font-semibold uppercase tracking-[0.1em] text-muted-foreground">{label}</span>}
      </div>
    </div>
  );
}

export function ScoreBar({ score, tone }: { score: number; tone?: string }) {
  const color = tone ?? (score >= 70 ? "var(--mint)" : score >= 50 ? "var(--primary)" : score >= 35 ? "var(--amber)" : "var(--brick)");
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
      <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${Math.max(2, score)}%`, background: color }} />
    </div>
  );
}
