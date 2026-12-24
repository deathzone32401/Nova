"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { Logo } from "@/components/Logo";
import { api, errorMessage } from "@/lib/client";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const isLogin = mode === "login";
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await api(`/api/auth/${mode}`, { method: "POST", body: isLogin ? { email, password } : { name, email, password } });
      window.location.href = "/";
    } catch (err) {
      setError(errorMessage(err));
      setLoading(false);
    }
  }

  const input =
    "w-full rounded-xl border border-line bg-surface2 px-3.5 py-3 text-[0.95rem] text-fg placeholder:text-muted/70 outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/25";

  return (
    <main className="nova-bg flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm animate-fade-up">
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <Logo size={40} />
          <p className="text-sm text-muted">Tu inteligencia artificial personal</p>
        </div>
        <form onSubmit={submit} className="space-y-4 rounded-2xl border border-line bg-surface/80 p-6 shadow-2xl shadow-black/20 backdrop-blur">
          <h1 className="text-lg font-semibold">{isLogin ? "Inicia sesión" : "Crea tu cuenta"}</h1>
          {!isLogin && (
            <label className="block space-y-1.5">
              <span className="text-sm text-muted">Nombre</span>
              <input className={input} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required maxLength={80} placeholder="Tu nombre" />
            </label>
          )}
          <label className="block space-y-1.5">
            <span className="text-sm text-muted">Email</span>
            <input className={input} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required placeholder="tu@email.com" />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm text-muted">Contraseña</span>
            <input
              className={input}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={isLogin ? "current-password" : "new-password"}
              required
              minLength={isLogin ? undefined : 8}
              placeholder={isLogin ? "Tu contraseña" : "Mínimo 8 caracteres"}
            />
          </label>
          {error && (
            <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2.5 text-sm text-red-400">
              <AlertCircle size={16} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          <button
            type="submit"
            disabled={loading}
            className="nova-gradient flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 font-medium text-white transition hover:brightness-110 disabled:opacity-60"
          >
            {loading && <Loader2 size={16} className="animate-spin" />}
            {isLogin ? "Entrar" : "Crear cuenta"}
          </button>
        </form>
        <p className="mt-5 text-center text-sm text-muted">
          {isLogin ? "¿No tienes cuenta?" : "¿Ya tienes cuenta?"}{" "}
          <Link href={isLogin ? "/register" : "/login"} className="font-medium text-accent hover:underline">
            {isLogin ? "Regístrate" : "Inicia sesión"}
          </Link>
        </p>
      </div>
    </main>
  );
}
