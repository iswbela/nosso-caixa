"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";
import { brl } from "@/lib/money";
import { monthLabel } from "@/lib/month";
import { invoiceMonthFor } from "@/lib/finance";
import { decodeStatement, parseStatement, type ParsedStatement, type StatementRow } from "@/lib/statement";
import { useApp } from "./AppProvider";
import { Icon } from "./Icons";
import { NO_SHARE, ShareSelect, type ShareValue } from "./Share";
import { Field, Modal } from "./ui";

/** `replaces`: compra provisória (Open Finance) que esta linha vai substituir. */
type Dup = { duplicate: "exact" | "similar" | null; match: string | null; replaces?: string | null };
type Row = StatementRow & { on: boolean; dup: Dup; share: ShareValue };

const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const NO_DUP: Dup = { duplicate: null, match: null };

/** Fatura mais provável do arquivo: a que recebe mais compras à vista/1ª parcela pelo fechamento do cartão. */
function guessInvoice(rows: StatementRow[], card: { closingDay: number; dueDay: number }): number {
  const count = new Map<number, number>();
  for (const r of rows) {
    if (r.installment !== 1) continue; // parcelas antigas vêm com a data de abertura da fatura
    const m = invoiceMonthFor(card, r.date);
    count.set(m, (count.get(m) ?? 0) + 1);
  }
  if (count.size === 0) return invoiceMonthFor(card, rows[rows.length - 1].date);
  return [...count.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0];
}

export function ImportStatement({ onClose, initialCard }: { onClose: () => void; initialCard?: string }) {
  const { cards, contacts, people, toast } = useApp();
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [cardId, setCardId] = useState(initialCard && cards.some((c) => c.id === initialCard) ? initialCard : (cards[0]?.id ?? ""));
  const [fileName, setFileName] = useState("");
  const [parsed, setParsed] = useState<ParsedStatement | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [guess, setGuess] = useState<number | null>(null);
  const [invoice, setInvoice] = useState<number | null>(null);
  const [bulk, setBulk] = useState<ShareValue>(NO_SHARE);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const card = cards.find((c) => c.id === cardId);
  const canShare = contacts.length > 0 || people.length > 1;

  async function readFile(f: File) {
    setError(null);
    setParsed(null);
    setFileName(f.name);
    try {
      if (f.size > 2_000_000) throw new Error("Arquivo grande demais (máx. 2 MB).");
      const p = parseStatement(decodeStatement(await f.arrayBuffer()));
      setParsed(p);
      setBulk(NO_SHARE);
      setRows(p.rows.map((r) => ({ ...r, on: true, dup: NO_DUP, share: NO_SHARE })));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  // Fatura sugerida a partir do fechamento do cartão escolhido.
  const closingDay = card?.closingDay;
  const dueDay = card?.dueDay;
  useEffect(() => {
    if (!parsed || closingDay == null || dueDay == null) return;
    const g = guessInvoice(parsed.rows, { closingDay, dueDay });
    setGuess(g);
    setInvoice(g);
  }, [parsed, closingDay, dueDay]);

  const payloadRow = (r: StatementRow, share: ShareValue = NO_SHARE) => ({
    description: r.description.trim() || r.original,
    amount: r.amount,
    date: r.date,
    installment: r.installment,
    installments: r.installments,
    shared: share.shared,
    contactId: share.contactId,
    contactPercent: share.contactId ? share.contactPercent : 50,
  });

  // Ao trocar arquivo, cartão ou fatura, confere o que já está lançado no cartão.
  useEffect(() => {
    if (!parsed || !cardId || invoice == null) return;
    let alive = true;
    setChecking(true);
    api<{ rows: Dup[] }>("POST", "/api/purchases/import", { cardId, invoiceMonth: invoice, commit: false, rows: parsed.rows.map((r) => payloadRow(r)) })
      .then((res) => {
        if (!alive) return;
        setRows((cur) => cur.map((r, i) => ({ ...r, dup: res.rows[i] ?? NO_DUP, on: res.rows[i]?.duplicate == null })));
      })
      .catch((e) => alive && setError((e as Error).message))
      .finally(() => alive && setChecking(false));
    return () => {
      alive = false;
    };
  }, [parsed, cardId, invoice]);

  const selected = rows.filter((r) => r.on);
  const total = selected.reduce((s, r) => s + r.amount, 0);
  const dupCount = rows.filter((r) => r.dup.duplicate).length;
  const months = guess == null ? [] : [-2, -1, 0, 1, 2].map((k) => guess + k);
  const setRow = (i: number, patch: Partial<Row>) => setRows((cur) => cur.map((r, k) => (k === i ? { ...r, ...patch } : r)));

  function applyBulk(v: ShareValue) {
    setBulk(v);
    setRows((cur) => cur.map((r) => (r.on ? { ...r, share: v } : r)));
  }

  async function submit() {
    if (!card || invoice == null || selected.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ created: number; replaced?: number; leftover?: number }>("POST", "/api/purchases/import", {
        cardId,
        invoiceMonth: invoice,
        fileName: fileName || "fatura",
        format: parsed?.format ?? "csv",
        commit: true,
        rows: selected.map((r) => payloadRow(r, r.share)),
      });
      router.refresh();
      onClose();
      const done = res.created + (res.replaced ?? 0);
      let msg = `${done} ${done === 1 ? "gasto importado" : "gastos importados"} para ${card.label}`;
      if (res.replaced) msg += ` · ${res.replaced} ${res.replaced === 1 ? "provisória conferida" : "provisórias conferidas"}`;
      if (res.leftover) msg += ` · ${res.leftover} ${res.leftover === 1 ? "provisória não apareceu" : "provisórias não apareceram"} na fatura`;
      toast(msg);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (cards.length === 0) {
    return (
      <Modal title="Importar fatura" onClose={onClose}>
        <div className="modal-body">
          <div className="empty">Cadastre um cartão primeiro: toda fatura importada entra em um cartão.</div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      title="Importar fatura"
      onClose={onClose}
      wide={Boolean(parsed)}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Cancelar
          </button>
          {parsed && (
            <button type="button" className="btn primary" disabled={busy || checking || selected.length === 0} onClick={submit}>
              {busy ? "Importando…" : `Importar ${selected.length} ${selected.length === 1 ? "gasto" : "gastos"}`}
            </button>
          )}
        </>
      }
    >
      <div className="modal-body">
        {error && <div className="error">{error}</div>}
        <div className="field-row">
          <Field label="Cartão da fatura" hint="Os gastos entram só neste cartão">
            <select className="input" value={cardId} onChange={(e) => setCardId(e.target.value)}>
              {cards.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </Field>
          {parsed && invoice != null ? (
            <Field label="Fatura" hint="Pelo dia de fechamento do cartão">
              <select className="input" value={invoice} onChange={(e) => setInvoice(Number(e.target.value))}>
                {months.map((m) => (
                  <option key={m} value={m}>
                    {monthLabel(m)}
                  </option>
                ))}
              </select>
            </Field>
          ) : (
            <div />
          )}
        </div>

        <label className="dropzone">
          <input ref={fileRef} type="file" accept=".csv,.ofx,text/csv,application/x-ofx" onChange={(e) => e.target.files?.[0] && readFile(e.target.files[0])} />
          <Icon name="upload" width={22} height={22} />
          <span>
            <b>{fileName || "Escolher arquivo CSV ou OFX"}</b>
            <small>{parsed ? "Toque para trocar de arquivo" : "Exporte a fatura do cartão no app ou site do banco (ex.: Nubank) e escolha o arquivo aqui."}</small>
          </span>
        </label>

        {parsed && (
          <>
            <div className="import-summary">
              <span>
                <b>{rows.length}</b> gastos no arquivo
              </span>
              <span>
                <b>{rows.filter((r) => r.installments > 1).length}</b> parcelados
              </span>
              {dupCount > 0 && (
                <span>
                  <b>{dupCount}</b> já lançados ou parecidos (desmarcados)
                </span>
              )}
              {checking && <span className="muted">Conferindo o que já existe…</span>}
            </div>

            {canShare && (
              <div className="field">
                <span>Dividir todos os selecionados</span>
                <ShareSelect value={bulk} onChange={applyBulk} />
                <small>Você também pode escolher a divisão de cada gasto na lista, e mudar depois de importar.</small>
              </div>
            )}

            <div className="import-list" role="list">
              <div className="import-row head">
                <input
                  type="checkbox"
                  aria-label="Marcar todos"
                  checked={selected.length === rows.length}
                  onChange={(e) => setRows((cur) => cur.map((r) => ({ ...r, on: e.target.checked })))}
                />
                <span>{selected.length} selecionados</span>
                <b className="money">{brl(total)}</b>
              </div>
              {rows.map((r, i) => (
                <div key={i} className={`import-row${r.on ? "" : " off"}`} role="listitem">
                  <input type="checkbox" checked={r.on} onChange={(e) => setRow(i, { on: e.target.checked })} aria-label={`Importar ${r.description}`} />
                  <div className="import-main">
                    <input className="input" value={r.description} maxLength={120} onChange={(e) => setRow(i, { description: e.target.value })} aria-label="Nome do gasto" />
                    <div className="import-meta">
                      <span>{ddmm(r.date)}</span>
                      {r.installments > 1 && (
                        <span className="pill gray">
                          Parcela {r.installment}/{r.installments}
                        </span>
                      )}
                      {r.dup.duplicate === "exact" && <span className="pill amber">Já importado</span>}
                      {r.dup.duplicate === "similar" && <span className="pill amber">Parecido com “{r.dup.match}”</span>}
                      {r.dup.replaces && <span className="pill blue">Confere a provisória “{r.dup.replaces}”</span>}
                      {canShare && <ShareSelect compact value={r.share} disabled={!r.on} onChange={(v) => setRow(i, { share: v })} />}
                    </div>
                  </div>
                  <span className="money">{brl(r.amount)}</span>
                </div>
              ))}
            </div>
            {rows.some((r) => r.installments > 1) && (
              <p className="label">Parcelas são lançadas com o valor total da compra, então as próximas parcelas já aparecem nas faturas seguintes.</p>
            )}

            {parsed.ignored.length > 0 && (
              <details className="import-ignored">
                <summary>{parsed.ignored.length} lançamentos ignorados (pagamentos e estornos)</summary>
                {parsed.ignored.map((g, i) => (
                  <div key={i} className="row">
                    <span className="muted">{ddmm(g.date)}</span>
                    <span className="t" style={{ flex: 1 }}>
                      {g.original}
                    </span>
                    <span className="pill gray">{g.reason}</span>
                    <span className="money">{brl(g.amount)}</span>
                  </div>
                ))}
              </details>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
