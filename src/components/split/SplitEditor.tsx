"use client";

import { useRef, useState, type MouseEvent } from "react";
import Link from "next/link";
import { useApp, type ContactLite, type PersonLite } from "@/components/AppProvider";
import { Icon } from "@/components/Icons";
import { firstName } from "@/components/Share";
import { PURCHASE_SPLIT_MODES, splitKey, splitParts, type PurchaseSplitIn, type PurchaseSplitModeT } from "@/lib/finance";
import { brl, money } from "@/lib/money";
import { contactColor } from "@/lib/people";
import { matchesQuery } from "@/lib/search";
import { MoneyRoll, Roll, Segmented, SplitAvatar, SplitRows, SplitStack, type SplitStackHandle, type StackPerson } from "./SplitKit";

/** Como uma compra é dividida: pela regra da casa (`shared`) ou com as pessoas de `splits`. */
export interface SplitValue {
  shared: boolean;
  splitMode: PurchaseSplitModeT;
  ownerWeight: number;
  splits: PurchaseSplitIn[];
}

export const NO_SPLIT: SplitValue = { shared: false, splitMode: "EQUAL", ownerWeight: 1, splits: [] };

export const asMode = (m: string | null | undefined): PurchaseSplitModeT => (PURCHASE_SPLIT_MODES.includes(m as PurchaseSplitModeT) ? (m as PurchaseSplitModeT) : "EQUAL");

/** Divisão de uma compra vinda do servidor, no formato do editor. */
export function splitValueOf(p: { shared?: boolean; splitMode?: string; ownerWeight?: number; splits?: PurchaseSplitIn[] }): SplitValue {
  const splits = (p.splits ?? []).map(({ contactId, userId, weight, amount }) => ({ contactId: contactId ?? null, userId: userId ?? null, weight, amount }));
  return { shared: Boolean(p.shared) && splits.length === 0, splitMode: asMode(p.splitMode), ownerWeight: p.ownerWeight ?? 1, splits };
}

/** Corpo do pedido para gravar a divisão. */
export const splitPayload = (v: SplitValue) => ({ shared: v.shared, splitMode: v.splitMode, ownerWeight: v.ownerWeight, splits: v.splits });

/** Quem aparece na divisão: a pessoa do grupo ou de fora de cada linha, com nome, cor e foto. */
export function splitPerson(s: Pick<PurchaseSplitIn, "contactId" | "userId">, people: PersonLite[], contacts: ContactLite[]): StackPerson {
  if (s.contactId) {
    const i = contacts.findIndex((c) => c.id === s.contactId);
    const c = contacts[i];
    return { id: splitKey(s), name: c?.name ?? "Pessoa removida", color: contactColor(i), photo: c?.photo ?? null };
  }
  const p = people.find((x) => x.userId === s.userId);
  return { id: splitKey(s), name: p?.name ?? "Saiu do grupo", color: p?.color ?? "#9ca3af" };
}

/** "Só minha" | "Casa" | "Maria · 50/50" | "Maria · 100%" | "Maria e João" | "Maria +2" */
export function splitLabel(v: SplitValue, people: PersonLite[], contacts: ContactLite[]): string {
  if (v.shared) return "Casa";
  if (v.splits.length === 0) return "Só minha";
  const names = v.splits.map((s) => firstName(splitPerson(s, people, contacts).name));
  if (names.length === 1) {
    if (v.splitMode === "EQUAL") return `${names[0]} · 50/50`;
    if (v.splitMode === "SHARES" && v.ownerWeight === 0 && v.splits[0].weight > 0) return `${names[0]} · 100%`;
    return names[0];
  }
  return names.length === 2 ? `${names[0]} e ${names[1]}` : `${names[0]} +${names.length - 1}`;
}

const MODES: { k: PurchaseSplitModeT; label: string }[] = [
  { k: "EQUAL", label: "Iguais" },
  { k: "SHARES", label: "Cotas" },
  { k: "VALUES", label: "Valores" },
];

interface Option {
  key: string;
  name: string;
  hint: string;
  avatars: StackPerson[];
  on: boolean;
  /** onde o avatar pousa na pilha */
  lands: string;
}

interface Row extends StackPerson {
  label: string;
  sub: string;
  kind: "owner" | "member" | "contact" | "rule";
  split?: PurchaseSplitIn;
}

/**
 * Com quem a compra é dividida: a pilha de quem divide (com foto), o + que abre o painel de vidro
 * com as pessoas do grupo e de fora, a regra (iguais, cotas ou valores) e quanto cabe a cada um.
 * `amount` é o valor da compra (o total, ou o valor mensal de uma assinatura); `ownerId` é quem paga o cartão.
 */
export function SplitEditor({
  value,
  onChange,
  amount,
  ownerId,
  onNavigate,
}: {
  value: SplitValue;
  onChange: (v: SplitValue) => void;
  amount: number;
  ownerId: string;
  /** chamado antes de sair para a tela Pessoas (para fechar o formulário) */
  onNavigate?: () => void;
}) {
  const { people, contacts, viewerId } = useApp();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const stack = useRef<SplitStackHandle>(null);

  const ownerP = people.find((p) => p.userId === ownerId);
  const others = people.filter((p) => p.userId !== ownerId);
  const ownerName = ownerP?.name ?? "Quem pagou";
  const owner: Row = {
    id: "owner",
    name: ownerName,
    color: ownerP?.color ?? "#6b7280",
    label: ownerId === viewerId ? "Você" : ownerName,
    sub: value.splitMode === "VALUES" && value.splits.length ? "Pagou no cartão · fica com o resto" : "Pagou no cartão",
    kind: "owner",
  };
  const splits = value.splits.filter((s) => s.userId !== ownerId);
  const v = { ...value, splits };
  const alone = !v.shared && splits.length === 0;
  const parts = splitParts({ ...v, amount }, amount);
  const fixed = splits.reduce((s, x) => s + x.amount, 0);
  const over = v.splitMode === "VALUES" ? Math.max(0, fixed - amount) : 0;
  const memberP = (p: PersonLite): StackPerson => ({ id: `u:${p.userId}`, name: p.name, color: p.color });

  const rows: Row[] = [
    owner,
    ...(v.shared
      ? others.map((p) => ({ ...memberP(p), label: p.userId === viewerId ? "Você" : p.name, sub: "Pela regra da casa", kind: "rule" as const }))
      : splits.map((s) => {
          const sp = splitPerson(s, people, contacts);
          const contact = Boolean(s.contactId);
          return {
            ...sp,
            label: s.userId === viewerId ? "Você" : sp.name,
            sub: contact ? (ownerId === viewerId ? "Deve a você" : `Deve a ${firstName(ownerName)}`) : "Do grupo · entra no acerto da casa",
            kind: contact ? ("contact" as const) : ("member" as const),
            split: s,
          };
        })),
  ];
  const pile: StackPerson[] = rows.map(({ id, name, color, photo }) => ({ id, name, color, photo }));

  function set(next: Partial<SplitValue>) {
    const n = { ...v, ...next };
    // sem ninguém na divisão, a regra volta ao padrão
    if (n.splits.length === 0) Object.assign(n, { splitMode: "EQUAL", ownerWeight: 1 });
    onChange(n);
  }

  /** Adiciona ou tira pelo painel: ao adicionar, o avatar da linha voa até a pilha enquanto o painel fecha. */
  function toggle(o: Option, e: MouseEvent<HTMLButtonElement>) {
    setOpen(false);
    setQ("");
    if (o.on) {
      if (o.key === "house") set({ shared: false });
      else set({ splits: splits.filter((s) => splitKey(s) !== o.key) });
      return;
    }
    stack.current?.fly(o.lands, e.currentTarget.closest(".sp-opt")?.querySelector(".sp-av") ?? null);
    if (o.key === "house") return set({ shared: true, splits: [] });
    const [kind, id] = [o.key.slice(0, 1), o.key.slice(2)];
    const row: PurchaseSplitIn = { contactId: kind === "c" ? id : null, userId: kind === "u" ? id : null, weight: 1, amount: 0 };
    const c = contacts.find((x) => x.id === row.contactId);
    // a primeira pessoa de fora que costuma pagar tudo entra com a compra toda dela
    if (splits.length === 0 && c?.defaultPercent === 100) return set({ shared: false, splits: [row], splitMode: "SHARES", ownerWeight: 0 });
    set({ shared: false, splits: [...splits, row] });
  }

  function pickMode(k: PurchaseSplitModeT) {
    // em "Valores" os campos já vêm com a divisão que estava na tela
    if (k === "VALUES") return set({ splitMode: k, splits: splits.map((s) => ({ ...s, amount: (s.contactId ? parts.contacts.get(s.contactId) : parts.members.get(s.userId!)) ?? 0 })) });
    set({ splitMode: k, ownerWeight: k === "SHARES" ? v.ownerWeight : 1, splits: k === "SHARES" ? splits.map((s) => ({ ...s, weight: s.weight || 1 })) : splits });
  }

  const patchRow = (s: PurchaseSplitIn, patch: Partial<PurchaseSplitIn>) => set({ splits: splits.map((x) => (splitKey(x) === splitKey(s) ? { ...x, ...patch } : x)) });
  const partOf = (r: Row) => (r.kind === "owner" ? parts.owner : r.split?.contactId ? (parts.contacts.get(r.split.contactId) ?? 0) : r.split?.userId ? (parts.members.get(r.split.userId) ?? 0) : 0);

  const options: Option[] = [];
  if (people.length > 1 || v.shared) {
    options.push({ key: "house", name: "Contas da casa", hint: "Pela regra da casa · entra no acerto", avatars: people.map(memberP), on: v.shared, lands: others[0] ? `u:${others[0].userId}` : "owner" });
  }
  for (const p of others) {
    const key = `u:${p.userId}`;
    options.push({ key, name: p.userId === viewerId ? `${p.name} (você)` : p.name, hint: "Do grupo · entra no acerto da casa", avatars: [memberP(p)], on: splits.some((s) => splitKey(s) === key), lands: key });
  }
  contacts.forEach((c, i) => {
    const key = `c:${c.id}`;
    options.push({
      key,
      name: c.name,
      hint: c.defaultPercent === 100 ? "Costuma pagar tudo" : "Costuma ser meio a meio",
      avatars: [{ id: key, name: c.name, color: contactColor(i), photo: c.photo }],
      on: splits.some((s) => splitKey(s) === key),
      lands: key,
    });
  });
  const shown = options.filter((o) => matchesQuery(o.name, q));

  const hint = alone
    ? "Só sua por enquanto. Toque em + para dividir com alguém."
    : v.shared
      ? "Cada um paga a parte dele pela regra da casa, no acerto do mês."
      : over > 0
        ? `Os valores passam ${brl(over)} do total da compra.`
        : v.splitMode === "SHARES"
          ? "Quem tem mais cotas paga mais. Com zero cotas, não paga."
          : v.splitMode === "VALUES"
            ? "Digite quanto cada pessoa deve. Quem pagou fica com o resto."
            : "Cada pessoa paga a mesma parte.";

  return (
    <div className="sp-editor">
      <div className="sp-ehead">
        <span>Dividir com</span>
        <span className="sp-count">
          <Roll text={String(rows.length)} /> {rows.length === 1 ? "pessoa" : "pessoas"}
        </span>
      </div>
      <SplitStack ref={stack} people={pile} open={open} onOpen={setOpen} addLabel="Adicionar pessoas" popTitle="Adicionar pessoas">
        {options.length > 5 && (
          <label className="sp-search">
            <Icon name="search" />
            <input type="search" value={q} placeholder="Buscar pessoa" aria-label="Buscar pessoa" onChange={(e) => setQ(e.target.value)} />
          </label>
        )}
        <div className="sp-list">
          {shown.map((o) => (
            <div className="sp-opt" key={o.key}>
              <span className="sp-opt-stack">
                {o.avatars.slice(0, 3).map((a) => (
                  <SplitAvatar key={a.id} name={a.name} color={a.color} photo={a.photo} />
                ))}
              </span>
              <span className="sp-who">
                <b>{o.name}</b>
                <span>{o.hint}</span>
              </span>
              <button type="button" className={`sp-act${o.on ? " bad" : ""}`} onClick={(e) => toggle(o, e)}>
                {o.on ? "Remover" : "Adicionar"}
              </button>
            </div>
          ))}
          {shown.length === 0 && <div className="sp-empty">{options.length === 0 ? "Ninguém para dividir ainda." : "Ninguém com esse nome."}</div>}
        </div>
        <Link className="sp-foot-link" href="/pessoas" onClick={onNavigate}>
          Cadastrar ou editar pessoas
        </Link>
      </SplitStack>

      {!alone && !v.shared && <Segmented label="Como dividir" value={v.splitMode} options={MODES} onChange={pickMode} />}

      <SplitRows items={rows} keyOf={(r) => r.id}>
        {(r) => (
          <div className="sp-row">
            <SplitAvatar name={r.name} color={r.color} photo={r.photo} size="sm" />
            <span className="sp-who">
              <b>{r.label}</b>
              <span>{r.sub}</span>
            </span>
            {!alone && !v.shared && v.splitMode === "SHARES" && (
              <span className="sp-step" role="group" aria-label={`Cotas de ${r.name}`}>
                <button
                  type="button"
                  aria-label="Menos uma cota"
                  disabled={(r.split ? r.split.weight : v.ownerWeight) <= 0}
                  onClick={() => (r.split ? patchRow(r.split, { weight: r.split.weight - 1 }) : set({ ownerWeight: v.ownerWeight - 1 }))}
                >
                  −
                </button>
                <b>{r.split ? r.split.weight : v.ownerWeight}</b>
                <button
                  type="button"
                  aria-label="Mais uma cota"
                  disabled={(r.split ? r.split.weight : v.ownerWeight) >= 99}
                  onClick={() => (r.split ? patchRow(r.split, { weight: r.split.weight + 1 }) : set({ ownerWeight: v.ownerWeight + 1 }))}
                >
                  +
                </button>
              </span>
            )}
            {!v.shared && v.splitMode === "VALUES" && r.split ? (
              <label className="sp-value">
                <span className="sp-sr">Valor de {r.name}</span>
                <span aria-hidden="true">R$</span>
                <input
                  inputMode="numeric"
                  value={money(r.split.amount)}
                  onChange={(e) => patchRow(r.split!, { amount: Math.min(99_999_999, Number(e.target.value.replace(/\D/g, "") || "0")) })}
                />
              </label>
            ) : v.shared ? (
              <span className="sp-rule">regra da casa</span>
            ) : (
              <span className="sp-amt">
                <MoneyRoll cents={partOf(r)} />
              </span>
            )}
          </div>
        )}
      </SplitRows>
      <p className={`sp-hint${over > 0 ? " bad" : ""}`}>{hint}</p>
    </div>
  );
}
