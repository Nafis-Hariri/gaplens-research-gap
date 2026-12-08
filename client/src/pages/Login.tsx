import { useState, type FormEvent } from "react";
import { Link, Redirect } from "wouter";
import { useAuth } from "@/_core/useAuth";
import AppShell from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function Login() {
  const { login, user } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal masuk.");
    } finally {
      setBusy(false);
    }
  }

  if (user) return <Redirect to="/dashboard" />;

  return (
    <AppShell>
      <div className="mx-auto max-w-[400px] py-6">
        <p className="t-caption">Masuk</p>
        <h1 className="t-h2 mt-2">Lanjutkan pustaka analisismu.</h1>
        <p className="mt-2 text-[0.875rem] text-muted-foreground">
          Semua analisis tersimpan di akunmu dan bisa dibuka lagi kapan saja.
        </p>

        <form onSubmit={onSubmit} className="paper-card mt-6 space-y-4 p-6">
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="h-10"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Sandi</Label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="h-10"
            />
          </div>
          {error && (
            <p role="alert" className="rounded-[9px] border border-brick/30 bg-brick/[0.07] px-3 py-2 text-[0.8125rem] text-brick">
              {error}
            </p>
          )}
          <Button type="submit" className="h-10 w-full" disabled={busy}>
            {busy ? "Memeriksa…" : "Masuk"}
          </Button>
        </form>

        <p className="mt-4 text-center text-[0.8125rem] text-muted-foreground">
          Belum punya akun?{" "}
          <Link to="/signup" className="font-medium text-primary underline-offset-4 hover:underline">
            Daftar
          </Link>
        </p>
      </div>
    </AppShell>
  );
}
