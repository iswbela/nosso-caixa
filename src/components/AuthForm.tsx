"use client";

import { useId, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";
import { Icon } from "./Icons";

// Ícones só destas telas (traço igual ao de Icons.tsx).
const GLYPHS: Record<string, ReactNode> = {
  user: <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20a7.5 7.5 0 0 1 15 0" />,
  mail: <path d="M4 6.5A1.5 1.5 0 0 1 5.5 5h13A1.5 1.5 0 0 1 20 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5zM4.5 7l7.5 6 7.5-6" />,
  lock: <path d="M6.5 11h11A1.5 1.5 0 0 1 19 12.5v6a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 18.5v-6A1.5 1.5 0 0 1 6.5 11zM8 11V8a4 4 0 0 1 8 0v3" />,
  eye: <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z" />,
  eyeOff: <path d="M4 4l16 16M9.9 5.8a9 9 0 0 1 2.1-.3c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-3 3.8M14.1 14.1a3 3 0 0 1-4.2-4.2M6.3 7.4A16.5 16.5 0 0 0 2.5 12S6 18.5 12 18.5a9 9 0 0 0 3.8-.8" />,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
};

function Glyph({ name }: { name: keyof typeof GLYPHS }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {GLYPHS[name]}
    </svg>
  );
}

function AuthField({
  label,
  icon,
  hint,
  ok = false,
  trailing,
  ...input
}: {
  label: string;
  icon: keyof typeof GLYPHS;
  hint?: string;
  /** mostra o selo verde quando o valor passa na validação do navegador */
  ok?: boolean;
  trailing?: ReactNode;
} & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className="au-field">
      <label htmlFor={id}>{label}</label>
      <div className="au-control">
        <Glyph name={icon} />
        <input id={id} aria-describedby={hint ? `${id}-hint` : undefined} {...input} />
        {ok && (
          <span className="au-ok" aria-hidden="true">
            <Icon name="check" strokeWidth={3} />
          </span>
        )}
        {trailing}
      </div>
      {hint && <small id={`${id}-hint`}>{hint}</small>}
    </div>
  );
}

export function AuthForm({ mode, invite, next }: { mode: "login" | "register"; invite?: string; next?: string }) {
  const router = useRouter();
  const [f, setF] = useState({ name: "", email: "", password: "" });
  const [remember, setRemember] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const register = mode === "register";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (register) {
        await api("POST", "/api/auth/register", { ...f, invite, remember });
      } else {
        await api("POST", "/api/auth/login", { email: f.email, password: f.password, remember });
        if (invite) await api("POST", `/api/invites/${invite}/accept`).catch(() => null);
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
    <>
      <form className="au-form" onSubmit={submit}>
        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}
        {register && (
          <AuthField
            label="Seu nome"
            icon="user"
            ok
            placeholder="Como te chamam em casa"
            autoFocus
            autoComplete="name"
            value={f.name}
            onChange={(e) => setF({ ...f, name: e.target.value })}
            required
            maxLength={80}
          />
        )}
        <AuthField
          label="E-mail"
          icon="mail"
          ok={register}
          type="email"
          placeholder="voce@email.com"
          autoFocus={!register}
          autoComplete="email"
          value={f.email}
          onChange={(e) => setF({ ...f, email: e.target.value })}
          required
        />
        <AuthField
          label="Senha"
          icon="lock"
          ok={register}
          hint={register ? "Mínimo de 8 caracteres" : undefined}
          type={showPassword ? "text" : "password"}
          placeholder={register ? "Crie uma senha" : "Sua senha"}
          autoComplete={register ? "new-password" : "current-password"}
          value={f.password}
          onChange={(e) => setF({ ...f, password: e.target.value })}
          required
          minLength={register ? 8 : 1}
          trailing={
            <button
              type="button"
              className="au-eye"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
              title={showPassword ? "Ocultar senha" : "Mostrar senha"}
              aria-pressed={showPassword}
            >
              <Glyph name={showPassword ? "eyeOff" : "eye"} />
            </button>
          }
        />
        <label className="au-check">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          <i aria-hidden="true">
            <Icon name="check" strokeWidth={3} />
          </i>
          Permanecer conectado
        </label>
        <button className="au-btn" type="submit" disabled={busy}>
          {busy ? "Aguarde…" : register ? "Criar conta" : "Entrar"}
          {!busy && <Glyph name="arrow" />}
        </button>
      </form>
      <div className="au-alt">
        {register ? (
          <>
            Já tem conta? <Link href={`/login${q}`}>Entrar</Link>
          </>
        ) : (
          <>
            Ainda não tem conta? <Link href={`/cadastro${q}`}>Criar conta</Link>
          </>
        )}
      </div>
    </>
  );
}
