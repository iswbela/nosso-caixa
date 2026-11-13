// Moldura das telas de fora do app (entrar, criar conta, convite):
// fundo com luzes, cartão de vidro e, no modo dividido, a vitrine escura à esquerda.
import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { ThemeToggle } from "./ThemeToggle";
import "./auth.css";

function Logo() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#2563eb" />
      <circle cx="12.5" cy="16" r="6" fill="#fff" />
      <circle cx="19.5" cy="16" r="6" fill="#f43f5e" fillOpacity=".9" />
    </svg>
  );
}

export async function AuthShell({
  eyebrow,
  title,
  text,
  solo = false,
  children,
}: {
  /** linha pequena acima do título da vitrine */
  eyebrow?: string;
  title?: string;
  text?: string;
  /** só o cartão do formulário, sem a vitrine (convite) */
  solo?: boolean;
  children: ReactNode;
}) {
  const theme = (await cookies()).get("nc_theme")?.value === "dark" ? "dark" : "light";
  return (
    <div className="au">
      <div className="au-bg" aria-hidden="true">
        <div className="au-stars" />
        <div className="au-blob a" />
        <div className="au-blob b" />
        <div className="au-blob c" />
      </div>
      <ThemeToggle initial={theme} />
      <div className={`au-stage${solo ? " solo" : ""}`}>
        <div className="au-shell">
          {!solo && (
            <aside className="au-side">
              <div className="au-brand">
                <Logo />
                <div>
                  <b>Nosso Caixa</b>
                  <span>Finanças compartilhadas</span>
                </div>
              </div>
              <div className="au-aurora" aria-hidden="true">
                <i className="grid" />
                <i className="ray a" />
                <i className="ray b" />
                <i className="ray c" />
              </div>
              <div className="au-hero">
                {eyebrow && <div className="au-eyebrow">{eyebrow}</div>}
                <h2>{title}</h2>
                {text && <p>{text}</p>}
                <div className="au-split" aria-hidden="true">
                  <div className="au-split-head">
                    <span>Cada um com a sua parte</span>
                    <span className="avatars">
                      <span className="avatar" style={{ background: "#2563eb" }}>N</span>
                      <span className="avatar" style={{ background: "#f43f5e" }}>C</span>
                    </span>
                  </div>
                  <div className="au-split-bar">
                    <i />
                    <i />
                  </div>
                </div>
              </div>
            </aside>
          )}
          <main className="au-main">
            <div>
              {solo && (
                <div className="au-brand" style={{ marginBottom: 22 }}>
                  <Logo />
                  <div>
                    <b>Nosso Caixa</b>
                    <span style={{ color: "var(--muted)" }}>Finanças compartilhadas</span>
                  </div>
                </div>
              )}
              {children}
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
