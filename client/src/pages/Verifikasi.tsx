import { useEffect } from "react";
import { Link } from "wouter";
import AppShell from "@/components/AppShell";
import { trpc } from "@/_core/trpc";
import { useAuth } from "@/_core/useAuth";
import { CheckCircle2, XCircle } from "lucide-react";

export default function Verifikasi() {
  const params = new URLSearchParams(typeof window !== "undefined" ? window.location.search : "");
  const token = params.get("token") ?? "";
  const utils = trpc.useUtils();
  const { user } = useAuth();
  const verify = trpc.auth.verifyEmail.useMutation({
    onSuccess: () => utils.auth.me.invalidate(),
  });

  useEffect(() => {
    if (token) verify.mutate({ token });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const loading = !!token && verify.isPending;

  return (
    <AppShell>
      <div className="mx-auto max-w-[440px] py-6">
        <p className="t-caption">Verifikasi email</p>
        <h1 className="t-h2 mt-2">Konfirmasi alamat emailmu.</h1>

        <div className="paper-card mt-6 space-y-4 p-6">
          {!token && (
            <p className="text-[0.875rem] text-muted-foreground">
              Tautan tidak membawa token verifikasi. Gunakan tautan dari email yang kami kirim.
            </p>
          )}

          {loading && <p className="text-[0.875rem] text-muted-foreground">Memverifikasi…</p>}

          {!!token && verify.isError && (
            <div className="flex items-start gap-2 rounded-[9px] border border-brick/30 bg-brick/[0.07] px-3 py-2 text-[0.875rem] text-brick">
              <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{verify.error.message}</span>
            </div>
          )}

          {!!token && verify.isSuccess && (
            <div className="flex items-start gap-2 rounded-[9px] border border-emerald-500/30 bg-emerald-500/[0.08] px-3 py-2 text-[0.875rem] text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>Email berhasil diverifikasi.</span>
            </div>
          )}

          <div className="flex flex-col gap-2 pt-1">
            {user ? (
              <Link
                to="/dashboard"
                className="focus-ring inline-flex h-10 items-center justify-center rounded-[10px] bg-primary px-4 text-[0.875rem] font-medium text-primary-foreground transition-opacity hover:opacity-90"
              >
                Ke pustaka analisis
              </Link>
            ) : (
              <Link
                to="/login"
                className="focus-ring inline-flex h-10 items-center justify-center rounded-[10px] bg-primary px-4 text-[0.875rem] font-medium text-primary-foreground transition-opacity hover:opacity-90"
              >
                Masuk
              </Link>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}