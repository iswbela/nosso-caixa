"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";
import { contactPart, contactSplit, invoiceMonthFor } from "@/lib/finance";
import { brl } from "@/lib/money";
import { monthLabel } from "@/lib/month";
import { QUICK_EXAMPLES, isoDate, parseQuickEntry, type QuickEntry } from "@/lib/quick-entry";
import { useApp } from "./AppProvider";
import { Icon } from "./Icons";
import { firstName } from "./Share";

// Chat flutuante de lançamentos: um botão no canto que abre uma janela pequena.

type Payload = {
  cardId: string;
  description: string;
  amount: number;
  installments: number;
  firstMonth: number;
  recurring: false;
  shared: boolean;
  contactId: string | null;
  contactPercent: number | undefined;
  purchasedAt: string;
};
/** Resposta do servidor: "matched" = a compra já estava na fatura e só recebeu a divisão. */
type Result = { id: string; outcome: "created" | "matched"; description: string; firstMonth: number; offInvoice: boolean };
type Saved = {
  id: number;
  from: "bot";
  kind: "saved";
  entry: QuickEntry;
  card: string;
  invoice: number;
  purchaseId: string;
  share: { name: string; percent: number; part: number } | null;
  outcome: "created" | "matched";
  /** nome da compra na fatura (o que já estava lá, quando só marcou a divisão) */
  title: string;
  /** lançamento de controle: não somou na fatura */
  offInvoice: boolean;
  payload: Payload;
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
  const { cards, contacts, people, toast, chatbot } = useApp();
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
    const payload: Payload = {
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
    };
    setBusy(true);
    try {
      // citando uma pessoa, o servidor primeiro procura a compra na fatura: se já está lá, só marca a divisão
      const p = await api<Result>("POST", "/api/purchases", { ...payload, reconcile: Boolean(contact) });
      const matched = p.outcome === "matched";
      push({
        from: "bot",
        kind: "saved",
        entry,
        card: card.label,
        invoice: matched && entry.installments === 1 ? p.firstMonth : invoice,
        purchaseId: p.id,
        share: contact ? { name: contact.name, percent, part: contactPart({ ...contactSplit(contact.id, percent), amount: entry.amount }, entry.amount) } : null,
        outcome: p.outcome,
        title: matched ? p.description : entry.description,
        offInvoice: p.offInvoice,
        payload,
      });
      router.refresh();
    } catch (err) {
      push({ from: "bot", kind: "error", text: (err as Error).message });
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  }

  const patchMsg = (m: Saved, patch: Partial<Saved>) => setMsgs((cur) => cur.map((x) => (x.id === m.id ? { ...m, ...patch } : x)));
  const untag = (m: Saved) => api("PATCH", `/api/purchases/${m.purchaseId}`, { shared: false, contactId: null });

  async function act(fn: () => Promise<void>) {
    try {
      await fn();
      router.refresh();
    } catch (err) {
      toast((err as Error).message);
    }
  }
  /** Desfaz: apaga a compra criada ou, se ela já estava na fatura, só tira a divisão. */
  const undo = (m: Saved) =>
    act(async () => {
      if (m.outcome === "matched") await untag(m);
      else await api("DELETE", `/api/purchases/${m.purchaseId}`);
      patchMsg(m, { undone: true });
    });
  /** A compra achada na fatura era outra: tira a divisão dela e lança esta como compra nova. */
  const asNew = (m: Saved) =>
    act(async () => {
      await untag(m);
      const p = await api<Result>("POST", "/api/purchases", { ...m.payload, offInvoice: false });
      patchMsg(m, { outcome: "created", purchaseId: p.id, title: m.entry.description, invoice: m.payload.firstMonth, offInvoice: false });
    });
  const toggleOff = (m: Saved) =>
    act(async () => {
      await api("PATCH", `/api/purchases/${m.purchaseId}`, { offInvoice: !m.offInvoice });
      patchMsg(m, { offInvoice: !m.offInvoice });
    });

  const example = contacts[0] ? `mcdonalds 47 hj ${contacts[0].name.toLowerCase()}` : null;

  return (
    <>
      {open && (
        <section className={`chat-pop panel${chatbot ? "" : " m-hide"}`} role="dialog" aria-label="Lançar gasto">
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
                      <>
                        Para dividir, cite a pessoa: {contacts.map((c) => firstName(c.name)).slice(0, 3).join(", ")}. Use “100%” ou “metade” para mudar a divisão. Se a
                        compra já estiver na fatura, só marco a divisão, sem lançar de novo.
                      </>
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
                        <b>{m.title}</b>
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
                      {m.outcome === "matched" && <div className="label">Essa compra já estava na fatura: só marquei a divisão, sem lançar de novo. O total da fatura não mudou.</div>}
                      {m.outcome === "created" && m.share && (
                        <div className="label">
                          {m.offInvoice
                            ? "Não somei na fatura: ela já foi importada até essa data e o valor já está nela. Só conta no que a pessoa deve."
                            : "Somei na fatura como compra nova."}
                        </div>
                      )}
                      {m.undone ? (
                        <div className="label">{m.outcome === "matched" ? "Divisão desfeita." : "Lançamento desfeito."}</div>
                      ) : (
                        <div className="saved-actions">
                          <button type="button" className="btn sm ghost" onClick={() => undo(m)}>
                            Desfazer
                          </button>
                          {m.outcome === "matched" && (
                            <button type="button" className="btn sm ghost" onClick={() => asNew(m)}>
                              É outra compra
                            </button>
                          )}
                          {m.outcome === "created" && m.share && (
                            <button type="button" className="btn sm ghost" onClick={() => toggleOff(m)}>
                              {m.offInvoice ? "Somar na fatura" : "Não somar na fatura"}
                            </button>
                          )}
                        </div>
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
      <button className={`fab${open ? " open" : ""}${chatbot ? "" : " m-hide"}`} onClick={() => setOpen((o) => !o)} aria-label={open ? "Fechar lançamento de gasto" : "Lançar gasto"} aria-expanded={open}>
        <Icon name={open ? "x" : "chat"} />
      </button>
    </>
  );
}
