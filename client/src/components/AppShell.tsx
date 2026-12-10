import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { Moon, Sun, Library, Plus, LogOut, Sparkles, MailWarning } from "lucide-react";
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
        "focus-ring inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
        className,
      )}
    >
      {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}

export function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/" className="focus-ring group flex items-center gap-2.5 rounded-md">
      <span className="relative flex h-8 w-8 items-center justify-center rounded-[9px] bg-primary text-primary-foreground">
        <Sparkles className="h-4 w-4" />
      </span>
      <span className="flex flex-col leading-none">
        <span className="font-display text-[1.0625rem] font-semibold tracking-tight">GapLens</span>
        {!compact && (
          <span className="mt-0.5 text-[0.625rem] uppercase tracking-[0.14em] text-muted-foreground">
            research gap analysis
          </span>
        )}
      </span>
    </Link>
  );
}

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

  const navItem = (href: string, label: string, Icon: typeof Library) => {
    const active = location === href || (href !== "/" && location.startsWith(href));
    return (
      <Link
        to={href}
        className={cn(
          "focus-ring inline-flex items-center gap-1.5 rounded-[9px] px-2.5 py-1.5 text-[0.8125rem] font-medium transition-colors",
          active ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
        )}
      >
        <Icon className="h-3.5 w-3.5" />
        {label}
      </Link>
    );
  };

  return (
    <div className="flex min-h-screen flex-col">
      <header className="no-print sticky top-0 z-30 border-b border-border bg-background/85 backdrop-blur-md">
        <div className={cn("mx-auto flex h-14 items-center justify-between gap-4 px-4 sm:px-6", wide ? "max-w-[1180px]" : "max-w-[980px]")}>
          <div className="flex items-center gap-5">
            <Wordmark />
            {user && (
              <nav className="hidden items-center gap-1 sm:flex">
                {navItem("/dashboard", "Pustaka", Library)}
                {navItem("/analisis/baru", "Analisis baru", Plus)}
              </nav>
            )}
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            {user ? (
              <>
                <span className="hidden max-w-[160px] truncate text-[0.8125rem] text-muted-foreground md:inline">
                  {user.email}
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await logout();
                    navigate("/");
                  }}
                  className="focus-ring inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-border px-3 text-[0.8125rem] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Keluar
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="focus-ring inline-flex h-9 items-center rounded-[10px] px-3 text-[0.8125rem] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  Masuk
                </Link>
                <Link
                  to="/signup"
                  className="focus-ring inline-flex h-9 items-center rounded-[10px] bg-primary px-3.5 text-[0.8125rem] font-medium text-primary-foreground transition-opacity hover:opacity-90"
                >
                  Mulai gratis
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {unverified && (
        <div className="border-b border-amber-500/40 bg-amber-500/10">
          <div className={cn("mx-auto flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-[0.8125rem] text-amber-900 dark:text-amber-200 sm:px-6", wide ? "max-w-[1180px]" : "max-w-[980px]")}>
            <span className="inline-flex items-center gap-2">
              <MailWarning className="h-4 w-4" />
              Email belum diverifikasi.
            </span>
            <button
              type="button"
              onClick={() => resend.mutate()}
              disabled={resend.isPending}
              className="focus-ring rounded-[9px] px-2.5 py-1 text-[0.8125rem] font-medium underline underline-offset-4 hover:text-foreground disabled:opacity-50"
            >
              {resend.isPending ? "Mengirim…" : resend.data?.delivered === false ? "Kirim ulang (email belum terpasang)" : "Kirim ulang tautan"}
            </button>
          </div>
        </div>
      )}

      <main className={cn("flex-1", bare ? "" : "mx-auto w-full px-4 py-8 sm:px-6 sm:py-10", wide ? "max-w-[1180px]" : "max-w-[980px]")}>
        {children}
      </main>

      <footer className="no-print border-t border-border">
        <div className={cn("mx-auto flex flex-col gap-2 px-4 py-6 text-[0.75rem] text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6", wide ? "max-w-[1180px]" : "max-w-[980px]")}>
          <p>
            GapLens menganalisis celah penelitian secara <strong className="font-medium text-foreground">heuristik</strong> —
            bukan systematic review.
          </p>
          <p className="t-mono text-[0.6875rem]">Crossref · OpenAlex · Semantic Scholar</p>
        </div>
      </footer>
    </div>
  );
}
