"use client";

import { useEffect, useState, type ReactNode } from "react";
import { money, splitMoney } from "@/lib/money";
import { Icon } from "./Icons";

export function Amount({ cents, size = "lg", approx }: { cents: number; size?: "xl" | "lg" | "md"; approx?: boolean }) {
  const [i, d] = splitMoney(cents);
  return (
    <span className={`amount ${size}`}>
      {approx && <span style={{ marginRight: ".2em" }}>≈</span>}
      <span className="cur">R$</span>
      {i}
      <span className="cents">,{d}</span>
    </span>
  );
}

export function initial(name: string) {
  const parts = name.trim().split(/\s+/);
  const last = parts[parts.length - 1];
  if (parts.length > 1 && /^\d+$/.test(last)) return last; // "Pessoa 1" -> "1"
  return (parts[0]?.[0] ?? "?").toUpperCase();
}

export function Avatar({ name, color, size, photo }: { name: string; color: string; size?: "lg"; photo?: string | null }) {
  // com foto, ela ocupa o lugar da inicial
  if (photo) return <span className={`avatar photo ${size ?? ""}`} style={{ backgroundImage: `url("${photo}")` }} title={name} role="img" aria-label={name} />;
  return (
    <span className={`avatar ${size ?? ""}`} style={{ background: color }} title={name}>
      {initial(name)}
    </span>
  );
}

export function Modal({
  title,
  onClose,
  children,
  footer,
  wide,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal${wide ? " wide" : ""}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Fechar">
            <Icon name="x" />
          </button>
        </div>
        {children}
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <label className="switch">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        {label}
        {hint && <small>{hint}</small>}
      </span>
    </label>
  );
}

/** Campo de dinheiro com máscara: digitar "12345" vira "123,45". */
export function MoneyInput({
  value,
  onChange,
  autoFocus,
  allowNegative,
  prefix = "R$",
}: {
  value: number;
  onChange: (cents: number) => void;
  autoFocus?: boolean;
  allowNegative?: boolean;
  /** símbolo da moeda mostrado dentro do campo */
  prefix?: string;
}) {
  const [neg, setNeg] = useState(value < 0);
  return (
    <div style={{ position: "relative" }}>
      <span style={{ position: "absolute", left: 12, top: 10, color: "var(--faint)", fontWeight: 600 }}>{prefix}</span>
      <input
        className="input"
        inputMode="numeric"
        autoFocus={autoFocus}
        style={{ paddingLeft: 20 + 9 * prefix.length, fontWeight: 600 }}
        value={(neg && value !== 0 ? "-" : "") + money(Math.abs(value))}
        onChange={(e) => {
          const raw = e.target.value;
          const isNeg = allowNegative ? raw.includes("-") : false;
          setNeg(isNeg);
          const digits = raw.replace(/\D/g, "").slice(0, 12);
          const cents = Number(digits || "0");
          onChange(isNeg ? -cents : cents);
        }}
      />
    </div>
  );
}

export function CheckCircle({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button className={`check-circle ${on ? "on" : ""}`} onClick={onClick} aria-label={label} aria-pressed={on}>
      {on && <Icon name="check" strokeWidth={3} />}
    </button>
  );
}

/** Campo de busca para filtrar listas e tabelas pelo texto. */
export function SearchBox({
  value,
  onChange,
  placeholder = "Filtrar por texto",
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="search-box">
      <Icon name="search" />
      <input className="input" type="search" value={value} placeholder={placeholder} aria-label={placeholder} onChange={(e) => onChange(e.target.value)} />
      {value && (
        <button type="button" className="icon-btn" aria-label="Limpar filtro" onClick={() => onChange("")}>
          <Icon name="x" />
        </button>
      )}
    </label>
  );
}
