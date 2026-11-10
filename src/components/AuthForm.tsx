"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";
import { Field } from "./ui";

export function AuthForm({ mode, invite, next }: { mode: "login" | "register"; invite?: string; next?: string }) {
  const router = useRouter();
  const [f, setF] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === "login") {
        await api("POST", "/api/auth/login", { email: f.email, password: f.password });
        if (invite) await api("POST", `/api/invites/${invite}/accept`).catch(() => null);
      } else {
        await api("POST", "/api/auth/register", { ...f, invite });
      }
      const dest = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
      router.push(dest);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const q = invite ? `?convite=${invite}` : "";

  return (
    <form onSubmit={submit}>
      {error && <div className="error">{error}</div>}
      {mode === "register" && (
        <Field label="Seu nome">
          <input className="input" autoFocus autoComplete="name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required maxLength={80} />
        </Field>
      )}
      <Field label="E-mail">
        <input
          className="input"
          type="email"
          autoFocus={mode === "login"}
          autoComplete="email"
          value={f.email}
          onChange={(e) => setF({ ...f, email: e.target.value })}
          required
        />
      </Field>
      <Field label="Senha" hint={mode === "register" ? "Mínimo de 8 caracteres" : undefined}>
        <input
          className="input"
          type="password"
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          value={f.password}
          onChange={(e) => setF({ ...f, password: e.target.value })}
          required
          minLength={mode === "register" ? 8 : 1}
        />
      </Field>
      <button className="btn primary" type="submit" disabled={busy}>
        {busy ? "Aguarde…" : mode === "login" ? "Entrar" : "Criar conta"}
      </button>
      <div className="auth-alt">
        {mode === "login" ? (
          <>
            Ainda não tem conta? <Link href={`/cadastro${q}`}>Criar conta</Link>
          </>
        ) : (
          <>
            Já tem conta? <Link href={`/login${q}`}>Entrar</Link>
          </>
        )}
      </div>
    </form>
  );
}

export function Brand() {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <div className="avatars">
        <span className="avatar lg" style={{ background: "#2563eb" }}>N</span>
        <span className="avatar lg" style={{ background: "#f43f5e" }}>C</span>
      </div>
      <div>
        <div className="brand-name" style={{ fontSize: 15 }}>Nosso Caixa</div>
        <div className="brand-sub">Finanças compartilhadas</div>
      </div>
    </div>
  );
}
