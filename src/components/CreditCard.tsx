import type { CSSProperties } from "react";
import { cardLook, type CardMark } from "@/lib/card-designs";
import { brl } from "@/lib/money";

export interface CardFace {
  bank: string;
  name: string;
  color: string;
  design?: string | null;
  network?: string | null;
  last4?: string | null;
  status?: string;
  due?: string;
  freeLimit?: number;
}

function Mark({ mark }: { mark: CardMark }) {
  const style: CSSProperties = {
    ["--s" as string]: mark.scale ?? 1,
    fontWeight: mark.weight ?? 700,
    fontStyle: mark.italic ? "italic" : undefined,
    letterSpacing: `${mark.spacing ?? 0}em`,
    ...(mark.badge ? { background: mark.badge.bg, color: mark.badge.fg } : {}),
  };
  return (
    <span className={`ccard-mark${mark.badge ? " badge" : ""}`} style={style}>
      {mark.text}
    </span>
  );
}

function Network({ network, mono }: { network: string; mono: boolean }) {
  if (network === "mastercard") {
    const [l, r, mid] = mono ? ["rgba(255,255,255,.5)", "rgba(255,255,255,.82)", "rgba(255,255,255,.66)"] : ["#eb001b", "#f79e1b", "#ff5f00"];
    return (
      <svg className="ccard-net mc" viewBox="0 0 40 25" role="img" aria-label="Mastercard">
        <circle cx="13" cy="12.5" r="12" fill={l} />
        <circle cx="27" cy="12.5" r="12" fill={r} />
        <path d="M20 2.75a12 12 0 0 1 0 19.5a12 12 0 0 1 0-19.5z" fill={mid} />
      </svg>
    );
  }
  if (network === "visa") return <span className="ccard-net visa">VISA</span>;
  if (network === "elo") return <span className="ccard-net elo">elo</span>;
  if (network === "amex") return <span className="ccard-net amex">AMEX</span>;
  return null;
}

/** Cartão no estilo da carteira do celular. Tudo dentro escala com a largura (cqw), então nunca deforma. */
export function CreditCard({ c, onClick, selected, className }: { c: CardFace; onClick?: () => void; selected?: boolean; className?: string }) {
  const look = cardLook(c);
  const cls = `ccard${selected ? " selected" : ""}${className ? ` ${className}` : ""}`;
  const style: CSSProperties = { background: look.bg, color: look.fg };
  const face = (
    <span className="ccard-face">
      <span className="ccard-top">
        <Mark mark={look.mark} />
        {c.status && <span className="ccard-status">{c.status}</span>}
      </span>
      <span className="ccard-bottom">
        <span className="ccard-info">
          {c.name && <span className="ccard-name">{c.name}</span>}
          {c.last4 && <span className="ccard-num">•••• {c.last4}</span>}
          {c.due !== undefined && (
            <span className="ccard-meta">
              Vence {c.due}
              {c.freeLimit !== undefined && <> · Livre {brl(c.freeLimit)}</>}
            </span>
          )}
        </span>
        <Network network={c.network ?? ""} mono={look.mono} />
      </span>
    </span>
  );
  const label = `Cartão ${c.bank} ${c.name}`.trim();
  return onClick ? (
    <button type="button" className={cls} style={style} onClick={onClick} aria-label={label} aria-pressed={selected}>
      {face}
    </button>
  ) : (
    <div className={cls} style={style} role="img" aria-label={label}>
      {face}
    </div>
  );
}
