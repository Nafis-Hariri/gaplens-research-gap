import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { Moon, Sun, Library, Plus, LogOut, MailWarning, Home } from "lucide-react";
import { useAuth } from "@/_core/useAuth";
import { trpc } from "@/_core/trpc";
import { cn } from "@/lib/utils";

function useTheme() {
  const [dark, setDark] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return localStorage.getItem("gaplens-theme") === "dark";
  });
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("gaplens-theme", dark ? "dark" : "light");
  }, [dark]);
  return { dark, toggle: () => setDark((d) => !d) };
}

export function ThemeToggle({ className }: { className?: string }) {
  const { dark, toggle } = useTheme();
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? "Aktifkan mode terang" : "Aktifkan mode gelap"}
      className={cn(
        "focus-ring inline-flex h-10 w-10 items-center justify-center rounded-full transition-colors hover:bg-current/10",
        className,
      )}
    >
      {dark ? <Sun className="h-[1.05rem] w-[1.05rem]" /> : <Moon className="h-[1.05rem] w-[1.05rem]" />}
    </button>
  );
}

export function GapLensLogo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 100 100"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M76 9C75 21 79 30 89 35C78 35 72 39 68 46C68 37 65 30 56 26C36 21 22 34 22 52C22 69 34 80 50 80C59 80 64 75 64 67L64 62C64 57.5 54 56 42 55.5L86 55C78 57 75 62 75 72C75 80 75.5 85 75 90C72 82 65 81 56 86.5C53 88.2 49 89 45 89C26 89 14 73 14 52C14 31 29 17 50 17C61 17 70 16 76 9Z" />
    </svg>
  );
}

export function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/" className="focus-ring group flex items-center gap-2.5 rounded-xl">
      <span className="relative flex h-9 w-9 items-center justify-center rounded-[13px] bg-primary text-primary-foreground shadow-[0_8px_20px_-8px_rgba(106,98,232,0.75)]">
        <GapLensLogo className="h-[1.3rem] w-[1.3rem]" />
      </span>
      <span className="flex flex-col leading-none">
        <span className="text-[1.0625rem] font-extrabold tracking-tight">GapLens</span>
        {!compact && (
          <span className="mt-1 text-[0.625rem] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            research gap analysis
          </span>
        )}
      </span>
    </Link>
  );
}

type NavEntry = { href: string; label: string; Icon: typeof Library; exact?: boolean };

const NAV: NavEntry[] = [
  { href: "/", label: "Beranda", Icon: Home, exact: true },
  { href: "/dashboard", label: "Pustaka", Icon: Library },
  { href: "/analisis/baru", label: "Analisis baru", Icon: Plus },
];

export default function AppShell({
  children,
  wide = false,
  bare = false,
}: {
  children: ReactNode;
  wide?: boolean;
  bare?: boolean;
}) {
  const { user, logout } = useAuth();
  const [location, navigate] = useLocation();
  const utils = trpc.useUtils();
  const resend = trpc.auth.resendVerification.useMutation({
    onSuccess: () => utils.auth.me.invalidate(),
  });
  const unverified = user && user.emailVerified === false;

  const isActive = (n: NavEntry) =>
    n.exact ? location === n.href : location === n.href || location.startsWith(n.href);

  const navItems = user ? NAV : NAV.slice(0, 1);

  return (
    <div className="min-h-screen">
      {/* ── Desktop: periwinkle curved-tab rail ─────────────────────────── */}
      <aside className="no-print fixed inset-y-4 left-4 z-40 hidden w-[78px] flex-col items-center rounded-[26px] bg-primary py-5 shadow-[0_18px_44px_-18px_rgba(106,98,232,0.65)] md:flex">
        <Link
          to="/"
          aria-label="GapLens, beranda"
          className="focus-ring flex h-11 w-11 items-center justify-center rounded-[15px] bg-white/15 text-white transition-colors hover:bg-white/25"
        >
          <GapLensLogo className="h-[1.45rem] w-[1.45rem]" />
        </Link>

        <nav className="mt-7 flex w-full flex-1 flex-col items-center gap-2">
          {navItems.map((n) => {
            const active = isActive(n);
            return (
              <Link
                key={n.href}
                to={n.href}
                title={n.label}
                aria-label={n.label}
                className={cn(
                  "focus-ring group relative flex h-12 w-12 items-center justify-center rounded-[16px] transition-all",
                  active
                    ? "bg-white text-primary shadow-[0_10px_24px_-12px_rgba(30,29,59,0.5)]"
                    : "text-white/70 hover:bg-white/15 hover:text-white",
                )}
              >
                <n.Icon className="h-[1.15rem] w-[1.15rem]" />
                {active && (
                  <span className="absolute -left-[19px] h-6 w-[3px] rounded-full bg-white" aria-hidden />
                )}
              </Link>
            );
          })}
        </nav>

        <div className="flex flex-col items-center gap-1.5">
          <ThemeToggle className="text-white/70 hover:text-white" />
          {user ? (
            <button
              type="button"
              onClick={async () => {
                await logout();
                navigate("/");
              }}
              aria-label="Keluar"
              title="Keluar"
              className="focus-ring inline-flex h-10 w-10 items-center justify-center rounded-full text-white/70 transition-colors hover:bg-white/15 hover:text-white"
            >
              <LogOut className="h-[1.05rem] w-[1.05rem]" />
            </button>
          ) : (
            <Link
              to="/login"
              aria-label="Masuk"
              title="Masuk"
              className="focus-ring inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25"
            >
              <LogOut className="h-[1.05rem] w-[1.05rem] rotate-180" />
            </Link>
          )}
        </div>
      </aside>

      <div className="flex min-h-screen flex-col md:pl-[110px]">
        {/* ── Mobile header ─────────────────────────────────────────────── */}
        <header className="no-print sticky top-0 z-30 flex items-center justify-between gap-3 bg-background/85 px-4 py-3 backdrop-blur-md md:hidden">
          <Wordmark />
          <div className="flex items-center gap-1">
            <ThemeToggle className="text-muted-foreground" />
            {user ? (
              <button
                type="button"
                onClick={async () => {
                  await logout();
                  navigate("/");
                }}
                aria-label="Keluar"
                className="focus-ring inline-flex h-10 items-center gap-1.5 rounded-full bg-muted px-3.5 text-[0.8125rem] font-semibold text-muted-foreground"
              >
                <LogOut className="h-3.5 w-3.5" />
                Keluar
              </button>
            ) : (
              <Link
                to="/signup"
                className="focus-ring inline-flex h-10 items-center rounded-full bg-primary px-4 text-[0.8125rem] font-semibold text-primary-foreground"
              >
                Mulai gratis
              </Link>
            )}
          </div>
        </header>

        {unverified && (
          <div className="no-print border-b border-amber/30 bg-amber/10">
            <div className="mx-auto flex max-w-[1180px] flex-wrap items-center justify-between gap-2 px-5 py-2 text-[0.8125rem] text-foreground sm:px-8">
              <span className="inline-flex items-center gap-2">
                <MailWarning className="h-4 w-4 text-amber" />
                Email belum diverifikasi.
              </span>
              <button
                type="button"
                onClick={() => resend.mutate()}
                disabled={resend.isPending}
                className="focus-ring rounded-full px-2.5 py-1 text-[0.8125rem] font-semibold underline underline-offset-4 disabled:opacity-50"
              >
                {resend.isPending
                  ? "Mengirim…"
                  : resend.data?.delivered === false
                    ? "Kirim ulang (email belum terpasang)"
                    : "Kirim ulang tautan"}
              </button>
            </div>
          </div>
        )}

        <main
          className={cn(
            "flex-1",
            bare ? "" : "mx-auto w-full px-5 py-8 sm:px-8 sm:py-10",
            wide ? "max-w-[1180px]" : "max-w-[980px]",
          )}
        >
          {children}
        </main>

        <footer className="no-print">
          <div
            className={cn(
              "mx-auto flex flex-col gap-1.5 px-5 pb-24 pt-4 text-[0.75rem] text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-8 md:pb-8",
              wide ? "max-w-[1180px]" : "max-w-[980px]",
            )}
          >
            <p>
              GapLens menganalisis celah penelitian secara{" "}
              <strong className="font-semibold text-foreground">heuristik</strong>, bukan systematic review.
            </p>
            <p className="t-mono text-[0.6875rem]">Crossref · OpenAlex · Semantic Scholar</p>
          </div>
        </footer>
      </div>

      {/* ── Mobile bottom nav ─────────────────────────────────────────── */}
      {user && (
        <nav className="no-print fixed inset-x-4 bottom-4 z-40 flex items-center justify-around rounded-full bg-primary px-3 py-2 shadow-[0_18px_44px_-18px_rgba(106,98,232,0.7)] md:hidden">
          {NAV.map((n) => {
            const active = isActive(n);
            return (
              <Link
                key={n.href}
                to={n.href}
                aria-label={n.label}
                className={cn(
                  "focus-ring inline-flex h-11 items-center gap-2 rounded-full px-4 text-[0.8125rem] font-semibold transition-colors",
                  active ? "bg-white text-primary" : "text-white/80",
                )}
              >
                <n.Icon className="h-[1.1rem] w-[1.1rem]" />
                <span className={active ? "inline" : "sr-only"}>{n.label}</span>
              </Link>
            );
          })}
        </nav>
      )}
    </div>
  );
}
