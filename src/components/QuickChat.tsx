"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";
import { contactPart, invoiceMonthFor } from "@/lib/finance";
import { brl } from "@/lib/money";
import { monthLabel } from "@/lib/month";
import { QUICK_EXAMPLES, isoDate, parseQuickEntry, type QuickEntry } from "@/lib/quick-entry";
import { useApp } from "./AppProvider";
import { Icon } from "./Icons";
import { firstName } from "./Share";

// Chat flutuante de lançamentos: um botão no canto que abre uma janela pequena.

type Saved = {
  id: number;
  from: "bot";
  kind: "saved";
  entry: QuickEntry;
  card: string;
  invoice: number;
  purchaseId: string;
  share: { name: string; percent: number; part: number } | null;
  undone?: boolean;
};
type Msg = { id: number; from: "user"; text: string } | { id: number; from: "bot"; kind: "error"; text: string } | Saved;
type NewMsg = Msg extends infer M ? (M extends Msg ? Omit<M, "id"> : never) : never;

const CARD_KEY = "nc_quick_card";
const WEEKDAY = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

function dayLabel(iso: string): string {
  const today = new Date();
  const [y, m, d] = iso.split("-").map(Number);
  const ddmm = `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}`;
  if (iso === isoDate(today)) return `hoje, ${ddmm}`;
  if (iso === isoDate(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1))) return `ontem, ${ddmm}`;
  return `${WEEKDAY[new Date(y, m - 1, d).getDay()]}, ${ddmm}${y !== today.getFullYear() ? `/${y}` : ""}`;
}

export function QuickChat() {
  const { cards, contacts, people, toast } = useApp();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [cardId, setCardId] = useState(cards[0]?.id ?? "");
  const [group, setGroup] = useState(false);
  const [text, setText] = useState("");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [busy, setBusy] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const nextId = useRef(1);
  const card = cards.find((c) => c.id === cardId) ?? cards[0];

  // lembra o último cartão usado neste aparelho
  useEffect(() => {
    try {
      const saved = localStorage.getItem(CARD_KEY);
      if (saved && cards.some((c) => c.id === saved)) setCardId(saved);
    } catch {}
  }, [cards]);
  function pickCard(id: string) {
    setCardId(id);
    try {
      localStorage.setItem(CARD_KEY, id);
    } catch {}
  }

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open]);
  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: "smooth" });
  }, [msgs, open]);

  const push = (m: NewMsg) => setMsgs((cur) => [...cur, { ...m, id: nextId.current++ } as Msg]);

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    const t = text.trim();
    if (!t || busy || !card) return;
    push({ from: "user", text: t });
    setText("");
    const r = parseQuickEntry(t, { contacts });
    if (!r.ok) {
      push({ from: "bot", kind: "error", text: r.error });
      return;
    }
    const contact = contacts.find((c) => c.id === r.entry.contactId) ?? null;
    const percent = contact ? (r.entry.percent ?? contact.defaultPercent) : 0;
    const entry = { ...r.entry, shared: !contact && (r.entry.shared || group) };
    const invoice = invoiceMonthFor(card, entry.date);
    setBusy(true);
    try {
      const p = await api<{ id: string }>("POST", "/api/purchases", {
        cardId: card.id,
        description: entry.description,
        amount: entry.amount,
        installments: entry.installments,
        firstMonth: invoice,
        recurring: false,
        shared: entry.shared,
        contactId: contact?.id ?? null,
        contactPercent: contact ? percent : undefined,
        purchasedAt: entry.date,
      });
      push({
        from: "bot",
        kind: "saved",
        entry,
        card: card.label,
        invoice,
        purchaseId: p.id,
        share: contact ? { name: contact.name, percent, part: contactPart({ contactId: contact.id, contactPercent: percent }, entry.amount) } : null,
      });
      router.refresh();
    } catch (err) {
      push({ from: "bot", kind: "error", text: (err as Error).message });
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  }

  async function undo(m: Saved) {
    try {
      await api("DELETE", `/api/purchases/${m.purchaseId}`);
      setMsgs((cur) => cur.map((x) => (x.id === m.id ? { ...m, undone: true } : x)));
      router.refresh();
    } catch (err) {
      toast((err as Error).message);
    }
  }

  const example = contacts[0] ? `mcdonalds 47 hj ${contacts[0].name.toLowerCase()}` : null;

  return (
    <>
      {open && (
        <section className="chat-pop panel" role="dialog" aria-label="Lançar gasto">
          <header className="chat-head">
            <b>Lançar gasto</b>
            {cards.length > 0 && (
              <select className="input" value={card?.id} onChange={(e) => pickCard(e.target.value)} aria-label="Cartão">
                {cards.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            )}
            <button className="icon-btn" onClick={() => setOpen(false)} aria-label="Fechar">
              <Icon name="x" />
            </button>
          </header>

          {cards.length === 0 ? (
            <div className="empty" style={{ flex: 1, justifyContent: "center", padding: 24 }}>
              Cadastre um cartão para lançar gastos.
              <Link className="btn primary" href="/cartoes" onClick={() => setOpen(false)}>
                Ir para Cartões
              </Link>
            </div>
          ) : (
            <>
              <div className="chat-log" ref={logRef} aria-live="polite">
                <div className="bubble bot">
                  Diga <b>o que foi</b>, <b>quanto</b> e <b>quando</b>, em qualquer ordem. Sem data, uso hoje.
                  <div className="chat-examples">
                    {[...(example ? [example] : []), ...QUICK_EXAMPLES.slice(0, example ? 2 : 3)].map((ex) => (
                      <button key={ex} type="button" className="pill gray" onClick={() => (setText(ex), inputRef.current?.focus())}>
                        {ex}
                      </button>
                    ))}
                  </div>
                  <small>
                    {contacts.length > 0 ? (
                      <>Para dividir, cite a pessoa: {contacts.map((c) => firstName(c.name)).slice(0, 3).join(", ")}. Use “100%” ou “metade” para mudar a divisão.</>
                    ) : (
                      <>
                        Para dividir um gasto com alguém, cadastre a pessoa em{" "}
                        <Link href="/pessoas" onClick={() => setOpen(false)} style={{ color: "var(--blue)", fontWeight: 600 }}>
                          Pessoas
                        </Link>{" "}
                        e cite o nome dela na frase.
                      </>
                    )}
                  </small>
                </div>
                {msgs.map((m) =>
                  m.from === "user" ? (
                    <div key={m.id} className="bubble user">
                      {m.text}
                    </div>
                  ) : m.kind === "error" ? (
                    <div key={m.id} className="bubble bot warn">
                      {m.text}
                    </div>
                  ) : (
                    <div key={m.id} className={`bubble bot saved${m.undone ? " undone" : ""}`}>
                      <div className="saved-top">
                        <Icon name={m.undone ? "x" : "check"} width={15} height={15} />
                        <b>{m.entry.description}</b>
                        <span className="money">{brl(m.entry.amount)}</span>
                      </div>
                      <div className="label">
                        {dayLabel(m.entry.date)}
                        {!m.entry.dateGiven && " (sem data, usei hoje)"} · {m.card} · fatura de {monthLabel(m.invoice).toLowerCase()}
                        {m.entry.installments > 1 && ` · ${m.entry.installments}x de ${brl(Math.floor(m.entry.amount / m.entry.installments))}`}
                        {m.entry.shared && " · dividido com o grupo"}
                      </div>
                      {m.share && (
                        <div className="label">
                          <span className="pill blue">Dividido com {m.share.name}</span> {m.share.percent === 100 ? "100%" : "meio a meio"}: parte de{" "}
                          {firstName(m.share.name)} {brl(m.share.part)}
                        </div>
                      )}
                      {m.undone ? (
                        <div className="label">Lançamento desfeito.</div>
                      ) : (
                        <button type="button" className="btn sm ghost" onClick={() => undo(m)}>
                          Desfazer
                        </button>
                      )}
                    </div>
                  ),
                )}
              </div>

              {people.length > 1 && (
                <label className="switch chat-group">
                  <input type="checkbox" checked={group} onChange={(e) => setGroup(e.target.checked)} />
                  <span>Dividir com o grupo (divisão da casa)</span>
                </label>
              )}
              <form className="chat-input" onSubmit={send}>
                <input
                  ref={inputRef}
                  className="input"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Ex.: mcdonalds 47 hoje"
                  aria-label="Descreva o gasto"
                  autoComplete="off"
                  enterKeyHint="send"
                  maxLength={200}
                />
                <button className="btn primary" type="submit" disabled={busy || !text.trim()} aria-label="Lançar">
                  <Icon name="send" />
                </button>
              </form>
            </>
          )}
        </section>
      )}
      <button className={`fab${open ? " open" : ""}`} onClick={() => setOpen((o) => !o)} aria-label={open ? "Fechar lançamento de gasto" : "Lançar gasto"} aria-expanded={open}>
        <Icon name={open ? "x" : "chat"} />
      </button>
    </>
  );
}
