"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/AppProvider";
import { Icon } from "@/components/Icons";
import { ImportStatement } from "@/components/ImportStatement";
import { api } from "@/lib/client";
import { invoiceMonthFor } from "@/lib/finance";
import { brl } from "@/lib/money";
import { monthLabel } from "@/lib/month";
import { QUICK_EXAMPLES, isoDate, parseQuickEntry, type QuickEntry } from "@/lib/quick-entry";

type Msg =
  | { id: number; from: "user"; text: string }
  | { id: number; from: "bot"; kind: "error"; text: string }
  | { id: number; from: "bot"; kind: "saved"; entry: QuickEntry; card: string; invoice: number; purchaseId: string; undone?: boolean };

type NewMsg = Msg extends infer M ? (M extends Msg ? Omit<M, "id"> : never) : never;

const CARD_KEY = "nc_quick_card";
const WEEKDAY = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

function dayLabel(iso: string): string {
  const today = new Date();
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const ddmm = `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}`;
  if (iso === isoDate(today)) return `hoje, ${ddmm}`;
  if (iso === isoDate(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1))) return `ontem, ${ddmm}`;
  return `${WEEKDAY[date.getDay()]}, ${ddmm}${y !== today.getFullYear() ? `/${y}` : ""}`;
}

export function QuickEntryView() {
  const { cards, people, toast } = useApp();
  const router = useRouter();
  const [cardId, setCardId] = useState(cards[0]?.id ?? "");
  const [shared, setShared] = useState(false);
  const [text, setText] = useState("");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [busy, setBusy] = useState(false);
  const [importing, setImporting] = useState(false);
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
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: "smooth" });
  }, [msgs]);

  const push = (m: NewMsg) => setMsgs((cur) => [...cur, { ...m, id: nextId.current++ } as Msg]);

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    const t = text.trim();
    if (!t || busy || !card) return;
    push({ from: "user", text: t });
    setText("");
    const r = parseQuickEntry(t);
    if (!r.ok) {
      push({ from: "bot", kind: "error", text: r.error });
      return;
    }
    const entry = { ...r.entry, shared: r.entry.shared || shared };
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
        purchasedAt: entry.date,
      });
      push({ from: "bot", kind: "saved", entry, card: card.label, invoice, purchaseId: p.id });
      router.refresh();
    } catch (err) {
      push({ from: "bot", kind: "error", text: (err as Error).message });
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  }

  async function undo(m: Extract<Msg, { kind: "saved" }>) {
    try {
      await api("DELETE", `/api/purchases/${m.purchaseId}`);
      setMsgs((cur) => cur.map((x) => (x.id === m.id ? { ...m, undone: true } : x)));
      router.refresh();
    } catch (err) {
      toast((err as Error).message);
    }
  }

  return (
    <>
      <section className="panel page-head">
        <div>
          <h1>Lançar gastos</h1>
          <p>Escreva o gasto do seu jeito, ou importe a fatura inteira do banco.</p>
        </div>
        <div className="actions">
          <button className="btn" onClick={() => setImporting(true)}>
            <Icon name="upload" /> Importar fatura (CSV/OFX)
          </button>
        </div>
      </section>

      {cards.length === 0 ? (
        <section className="panel">
          <div className="empty" style={{ padding: 48 }}>
            Cadastre um cartão para começar a lançar gastos.
          </div>
        </section>
      ) : (
        <section className="panel chat">
          <div className="chat-head">
            <label>
              <span className="label">Cartão</span>
              <select className="input" value={card?.id} onChange={(e) => pickCard(e.target.value)}>
                {cards.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            {people.length > 1 && (
              <label className="switch">
                <input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} />
                <span>Dividir com o grupo</span>
              </label>
            )}
          </div>

          <div className="chat-log" ref={logRef} aria-live="polite">
            <div className="bubble bot">
              Me conte o gasto com <b>o que foi</b>, <b>quanto</b> e <b>quando</b>, em qualquer ordem. Sem data, eu uso hoje.
              <div className="chat-examples">
                {QUICK_EXAMPLES.map((ex) => (
                  <button key={ex} type="button" className="pill gray" onClick={() => (setText(ex), inputRef.current?.focus())}>
                    {ex}
                  </button>
                ))}
              </div>
              <small>Também entendo “ontem”, “anteontem”, “terça”, “dia 5”, “10/11”, “em 3x” e “dividido”.</small>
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
                    {m.entry.shared && " · dividido"}
                  </div>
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
              autoFocus
            />
            <button className="btn primary" type="submit" disabled={busy || !text.trim()} aria-label="Lançar">
              <Icon name="send" /> <span className="label-long">Lançar</span>
            </button>
          </form>
        </section>
      )}

      {importing && <ImportStatement onClose={() => setImporting(false)} initialCard={card?.id} />}
    </>
  );
}
