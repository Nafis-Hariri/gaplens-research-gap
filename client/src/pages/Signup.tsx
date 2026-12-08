import { useState, type FormEvent } from "react";
import { Link, Redirect } from "wouter";
import { useAuth } from "@/_core/useAuth";
import AppShell from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function Signup() {
  const { signup, user } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await signup(email, password, name || undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mendaftar.");
    } finally {
      setBusy(false);
    }
  }

  if (user) return <Redirect to="/dashboard" />;

  return (
    <AppShell>
      <div className="mx-auto max-w-[400px] py-6">
        <p className="t-caption">Daftar</p>
        <h1 className="t-h2 mt-2">Buat pustaka analisis pribadi.</h1>
        <p className="mt-2 text-[0.875rem] text-muted-foreground">
          Gratis. Hasil analisismu hanya terlihat olehmu.
        </p>

        <form onSubmit={onSubmit} className="paper-card mt-6 space-y-4 p-6">
          <div className="space-y-2">
            <Label htmlFor="name">Nama</Label>
            <Input id="name" value={name} onChange={(e) => setName(e.target.value)} className="h-10" placeholder="Opsional" />
          </div>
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
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={8}
              required
              className="h-10"
            />
            <p className="text-[0.75rem] text-muted-foreground">Minimal 8 karakter.</p>
          </div>
          {error && (
            <p role="alert" className="rounded-[9px] border border-brick/30 bg-brick/[0.07] px-3 py-2 text-[0.8125rem] text-brick">
              {error}
            </p>
          )}
          <Button type="submit" className="h-10 w-full" disabled={busy}>
            {busy ? "Membuat akun…" : "Daftar"}
          </Button>
        </form>

        <p className="mt-4 text-center text-[0.8125rem] text-muted-foreground">
          Sudah punya akun?{" "}
          <Link to="/login" className="font-medium text-primary underline-offset-4 hover:underline">
            Masuk
          </Link>
        </p>
      </div>
    </AppShell>
  );
}
