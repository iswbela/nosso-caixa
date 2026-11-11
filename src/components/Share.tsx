"use client";

import { useApp, type ContactLite } from "./AppProvider";

/** Como uma compra é dividida: só de quem comprou, com o grupo, ou com uma pessoa de fora (50% ou 100%). */
export interface ShareValue {
  shared: boolean;
  contactId: string | null;
  contactPercent: number;
}
export const NO_SHARE: ShareValue = { shared: false, contactId: null, contactPercent: 0 };

export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

/** Corpo do PATCH da divisão: sem pessoa não vai percentual (a API só aceita 50 ou 100 e zera sozinha). */
export function sharePatch(v: ShareValue) {
  return v.contactId ? { shared: false, contactId: v.contactId, contactPercent: v.contactPercent === 100 ? 100 : 50 } : { shared: v.shared, contactId: null };
}

/** "Maria Clara · 50/50" | "Maria Clara · 100%" | "Grupo" | null */
export function shareLabel(v: ShareValue, contacts: ContactLite[]): string | null {
  if (v.contactId) {
    const c = contacts.find((x) => x.id === v.contactId);
    return `${c?.name ?? "Pessoa removida"} · ${v.contactPercent === 100 ? "100%" : "50/50"}`;
  }
  return v.shared ? "Grupo" : null;
}

export function ShareSelect({
  value,
  onChange,
  compact,
  disabled,
}: {
  value: ShareValue;
  onChange: (v: ShareValue) => void;
  compact?: boolean;
  disabled?: boolean;
}) {
  const { contacts, people } = useApp();
  const key = value.contactId ? `c:${value.contactId}` : value.shared ? "group" : "";
  const contact = contacts.find((c) => c.id === value.contactId);

  function pick(k: string) {
    if (k === "") return onChange(NO_SHARE);
    if (k === "group") return onChange({ shared: true, contactId: null, contactPercent: 0 });
    const c = contacts.find((x) => x.id === k.slice(2));
    if (c) onChange({ shared: false, contactId: c.id, contactPercent: c.defaultPercent });
  }

  return (
    <div className={`share${compact ? " compact" : ""}${key ? " on" : ""}`}>
      <select className="input" value={key} disabled={disabled} onChange={(e) => pick(e.target.value)} aria-label="Dividir com">
        <option value="">{compact ? "Só minha" : "Não dividir (só minha)"}</option>
        {(people.length > 1 || value.shared) && <option value="group">{compact ? "Grupo" : "Dividir com o grupo (divisão da casa)"}</option>}
        {contacts.map((c) => (
          <option key={c.id} value={`c:${c.id}`}>
            {compact ? c.name : `Dividir com ${c.name}`}
          </option>
        ))}
        {value.contactId && !contact && <option value={key}>Pessoa removida</option>}
      </select>
      {value.contactId && (
        <select
          className="input"
          value={value.contactPercent === 100 ? 100 : 50}
          disabled={disabled}
          onChange={(e) => onChange({ ...value, contactPercent: Number(e.target.value) })}
          aria-label="Como dividir"
        >
          <option value={50}>{compact ? "50/50" : "Meio a meio (50/50)"}</option>
          <option value={100}>{compact ? "100%" : `100% de ${contact ? firstName(contact.name) : "outra pessoa"}`}</option>
        </select>
      )}
    </div>
  );
}

/** Seletor de divisão que salva na hora, para usar nas listas de compras. */
export function PurchaseShare({ purchase }: { purchase: { id: string } & ShareValue }) {
  const { mutate } = useApp();
  return (
    <ShareSelect
      compact
      value={{ shared: purchase.shared, contactId: purchase.contactId, contactPercent: purchase.contactPercent }}
      onChange={(v) => mutate("PATCH", `/api/purchases/${purchase.id}`, sharePatch(v), "Divisão atualizada")}
    />
  );
}
