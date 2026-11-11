"use client";

import { Fragment, useRef, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { CreditCard } from "@/components/CreditCard";
import type { CardData, PurchaseData } from "@/components/Forms";
import { Icon } from "@/components/Icons";
import { ImportStatement } from "@/components/ImportStatement";
import { InvoiceTimeline } from "@/components/InvoiceTimeline";
import { Avatar, SearchBox } from "@/components/ui";
import { PurchaseShare } from "@/components/Share";
import { brl, money } from "@/lib/money";
import { MONTHS_SHORT, dateInMonth, monthKey, monthLabel, monthNum, monthShortLabel } from "@/lib/month";
import { CardArt } from "@/components/Illustrations";
import { exportInvoicePdf, slug } from "@/lib/pdf-export";
import { contactPart, ownCost, type cardSummary } from "@/lib/finance";
import { matchesQuery } from "@/lib/search";

/** `day`: data da compra (AAAA-MM-DD), usada para agrupar a lista por dia */
type Item = { purchase: PurchaseData; day: string; amount: number; index: number; total: number };

const MONTHS = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

/** "25 de Outubro" (com o ano quando não é o ano corrente) */
function dayLabel(day: string) {
  const [y, mo, d] = day.split("-").map(Number);
  const label = `${d} de ${MONTHS[mo - 1]}`;
  return y === new Date().getFullYear() ? label : `${label} de ${y}`;
}

/** Agrupa os itens por dia, do mais recente para o mais antigo (mantendo a ordem dentro do dia). */
function byDay(items: Item[]) {
  const groups = new Map<string, Item[]>();
  for (const i of [...items].sort((a, b) => b.day.localeCompare(a.day))) {
    const g = groups.get(i.day);
    if (g) g.push(i);
    else groups.set(i.day, [i]);
  }
  return [...groups];
}
function installmentLabel(i: Pick<Item, "purchase" | "index" | "total">) {
  return i.purchase.recurring ? "Assinatura" : i.total > 1 ? `${i.index}/${i.total}` : "À vista";
}

type Card = ReturnType<typeof cardSummary> & {
  raw: CardData & { pluggyAccountId?: string | null };
  paid: boolean;
  timeline: { month: number; total: number }[];
  items: Item[];
  /** lançamentos de controle: não somam na fatura */
  offItems: Item[];
};

export function CardsView({
  month,
  cards,
  archived,
  initialCard,
}: {
  month: number;
  cards: Card[];
  archived: CardData[];
  initialCard?: string;
}) {
  const { openForm, person, viewerId, mutate, contacts, toast } = useApp();
  const [importing, setImporting] = useState(false);
  const [query, setQuery] = useState("");
  const [who, setWho] = useState<string | null>(null);
  const [sel, setSel] = useState(initialCard && cards.some((c) => c.id === initialCard) ? initialCard : cards[0]?.id);
  const cur = cards.find((c) => c.id === sel) ?? cards[0];
  const owner = cur ? person(cur.raw.ownerId) : undefined;
  const sharedTotal = cur?.items.filter((i) => i.purchase.shared).reduce((s, i) => s + i.amount, 0) ?? 0;
  const contact = contacts.find((c) => c.id === who);
  const contactName = contact?.name.split(" ")[0];
  const all = cur ? [...cur.items, ...cur.offItems] : [];
  const items = all.filter((i) => (!contact || i.purchase.contactId === contact.id) && matchesQuery(i.purchase.description, query));
  const filtering = !!contact || query.trim() !== "";
  const itemsTotal = items.reduce((s, i) => s + (i.purchase.offInvoice ? 0 : i.amount), 0);
  const contactTotal = contact ? items.reduce((s, i) => s + contactPart(i.purchase, i.amount), 0) : 0;
  const ownTotal = items.reduce((s, i) => s + ownCost(i.purchase, i.amount), 0);
  const offTotal = (cur?.offItems ?? []).reduce((s, i) => s + i.amount, 0);
  const provisionalCount = (cur?.items ?? []).filter((i) => i.purchase.provisional).length;
  const cols = contact ? 6 : 5;
  const [exporting, setExporting] = useState(false);
  const detailRef = useRef<HTMLElement>(null);

  /** Exporta o que está na tabela: respeita "Todas" / "Só fulano" e o filtro de texto. */
  async function exportPdf() {
    if (!cur) return;
    setExporting(true);
    try {
      const name = `${cur.bank} ${cur.name}`;
      const filters = [contact ? `somente ${contact.name}` : "todas as compras", query.trim() ? `filtro "${query.trim()}"` : ""].filter(Boolean).join(" · ");
      await exportInvoicePdf({
        title: `Fatura ${name}`,
        subtitle: `${monthLabel(month)} · vence ${cur.due} · ${filters}`,
        fileName: slug(`fatura ${name} ${monthKey(month)}${contact ? ` ${contact.name}` : ""}`),
        partLabel: contact ? `Parte de ${contactName}` : undefined,
        rows: items.map((i) => ({
          description: i.purchase.description,
          day: i.day,
          installment: installmentLabel(i),
          amount: i.amount,
          part: contact ? contactPart(i.purchase, i.amount) : undefined,
          offInvoice: i.purchase.offInvoice,
        })),
        totals: contact
          ? [
              ["Total na fatura", brl(itemsTotal)],
              [`${contactName} deve`, brl(contactTotal)],
            ]
          : [["Total na fatura", brl(itemsTotal)]],
      });
    } catch {
      toast("Não foi possível gerar o PDF");
    } finally {
      setExporting(false);
    }
  }

  return (
    <>
      {cards.length > 0 && (
        <MobileInvoices
          month={month}
          cards={cards}
          onPick={(id) => {
            setSel(id);
            requestAnimationFrame(() => detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
          }}
          onImport={() => setImporting(true)}
          onNewCard={() => openForm({ type: "card" })}
        />
      )}
      <section className={`panel page-head${cards.length > 0 ? " desk-only" : ""}`}>
        <div>
          <h1>Cartões</h1>
          <p>Faturas de {monthLabel(month).toLowerCase()}, compras parceladas e assinaturas.</p>
        </div>
        <div className="actions">
          {cards.length > 0 && (
            <button className="btn" onClick={() => setImporting(true)}>
              <Icon name="upload" /> Importar fatura
            </button>
          )}
          <button className="btn" onClick={() => openForm({ type: "card" })}>
            <Icon name="plus" /> Novo cartão
          </button>
          <button className="btn primary" onClick={() => openForm({ type: "purchase", initial: cur ? { cardId: cur.id } : undefined })}>
            <Icon name="plus" /> Nova compra
          </button>
        </div>
      </section>

      {cards.length === 0 ? (
        <section className="panel">
          <div className="empty" style={{ padding: 48 }}>
            Nenhum cartão cadastrado ainda.
            <button className="btn primary" onClick={() => openForm({ type: "card" })}>
              Cadastrar cartão
            </button>
          </div>
        </section>
      ) : (
        <>
          <section className="panel desk-only" style={{ padding: 20 }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 16 }}>
              {cards.map((c) => (
                <div key={c.id} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <CreditCard className="full" c={c} selected={c.id === cur?.id} onClick={() => setSel(c.id)} />
                  <div className="label" style={{ display: "flex", justifyContent: "space-between" }}>
                    <span>{person(c.raw.ownerId)?.userId === viewerId ? "Seu cartão" : `De ${person(c.raw.ownerId)?.name}`}</span>
                    <b style={{ color: "var(--text)" }}>{brl(c.invoice)}</b>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {cur && (
            <section className="panel" style={{ padding: 20, scrollMarginTop: 96 }} ref={detailRef}>
              <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
                <div className="section-label" style={{ margin: 0 }}>
                  Próximas faturas
                </div>
                <span className="label">
                  {cur.bank} {cur.name}
                </span>
              </div>
              <InvoiceTimeline cardId={cur.id} months={cur.timeline} status={cur.status} />
            </section>
          )}

          {cur && (
            <div className="grid-3">
              <div className="panel stat">
                <div className="label">Fatura {monthShortLabel(month)}</div>
                <div className="v">{brl(cur.invoice)}</div>
                <div style={{ marginTop: 8 }}>
                  <span className={`pill ${cur.status === "Paga" ? "green" : cur.status === "Aberta" ? "blue" : "amber"}`}>{cur.status}</span>{" "}
                  <span className="label">vence {cur.due}</span>
                </div>
              </div>
              <div className="panel stat">
                <div className="label">Limite livre</div>
                <div className="v">{brl(cur.freeLimit)}</div>
                <div className="progress" style={{ marginTop: 10 }}>
                  <div style={{ width: `${cur.raw.limit > 0 ? Math.max(0, Math.min(100, (cur.freeLimit / cur.raw.limit) * 100)) : 0}%` }} />
                </div>
              </div>
              <div className="panel stat">
                <div className="label">Compras compartilhadas</div>
                <div className="v">{brl(sharedTotal)}</div>
                <div className="label" style={{ marginTop: 8 }}>
                  entram na divisão da casa
                </div>
              </div>
            </div>
          )}

          {cur && (
            <section className="panel" style={{ padding: 16 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", padding: "4px 6px 12px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  {owner && <Avatar name={owner.name} color={owner.color} />}
                  <b>
                    {cur.bank} {cur.name}
                  </b>
                  <span className="label">
                    fecha dia {cur.raw.closingDay} · vence dia {cur.raw.dueDay}
                    {cur.raw.pluggyAccountId ? " · ligado ao banco (Open Finance)" : ""}
                  </span>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button className="btn" disabled={items.length === 0 || exporting} onClick={exportPdf}>
                    <Icon name="download" /> {exporting ? "Gerando…" : "Exportar PDF"}
                  </button>
                  <button className="btn" onClick={() => openForm({ type: "card", initial: cur.raw })}>
                    <Icon name="pencil" /> Editar cartão
                  </button>
                  <button
                    className={`btn ${cur.paid ? "" : "primary"}`}
                    disabled={cur.invoice === 0 && !cur.paid}
                    onClick={() =>
                      mutate("POST", "/api/payments", { kind: "INVOICE", refId: cur.id, month, paid: !cur.paid }, cur.paid ? "Fatura reaberta" : "Fatura marcada como paga")
                    }
                  >
                    <Icon name="check" /> {cur.paid ? "Fatura paga" : "Marcar fatura paga"}
                  </button>
                </div>
              </div>
              <div className="table-filters">
                <SearchBox value={query} onChange={setQuery} placeholder="Filtrar compras por texto" />
                {contacts.length > 0 && (
                  <div className="tabs" role="group" aria-label="Filtrar por pessoa">
                    <button className={contact ? "" : "on"} aria-pressed={!contact} onClick={() => setWho(null)}>
                      Todas
                    </button>
                    {contacts.map((c) => (
                      <button key={c.id} className={c.id === contact?.id ? "on" : ""} aria-pressed={c.id === contact?.id} onClick={() => setWho(c.id === who ? null : c.id)}>
                        Só {c.name.split(" ")[0]}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Compra</th>
                      <th>Parcela</th>
                      <th>Dividir com</th>
                      <th className="num">Valor no mês</th>
                      {contact && <th className="num">Parte de {contactName}</th>}
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {items.length === 0 && (
                      <tr>
                        <td colSpan={cols}>
                          <div className="empty">
                            {all.length === 0
                              ? "Nenhuma compra nesta fatura."
                              : contact && !query.trim()
                                ? `Nenhuma compra dividida com ${contactName} nesta fatura.`
                                : "Nenhuma compra encontrada com esse filtro."}
                          </div>
                        </td>
                      </tr>
                    )}
                    {byDay(items).map(([day, group]) => (
                      <Fragment key={day}>
                        <tr className="day-row">
                          <td colSpan={cols}>{dayLabel(day)}</td>
                        </tr>
                        {group.map((i) => (
                      <tr key={i.purchase.id}>
                        <td style={{ fontWeight: 600 }}>
                          {i.purchase.description}
                          {i.purchase.offInvoice && (
                            <>
                              {" "}
                              <span className="pill gray" title="Lançamento de controle: não soma na fatura">
                                Fora da fatura
                              </span>
                            </>
                          )}
                          {i.purchase.provisional && (
                            <>
                              {" "}
                              <span className="pill blue" title="Trazida pelo Open Finance. Será conferida quando a fatura for importada.">
                                Provisória
                              </span>
                            </>
                          )}
                        </td>
                        <td className="muted">
                          {installmentLabel(i)}
                        </td>
                        <td>
                          <PurchaseShare purchase={i.purchase} />
                        </td>
                        <td className={`num ${contact || i.purchase.offInvoice ? "muted" : "money"}`}>{brl(i.amount)}</td>
                        {contact && <td className="num money">{brl(contactPart(i.purchase, i.amount))}</td>}
                        <td>
                          <div className="row-actions">
                            <button className="icon-btn" aria-label="Editar compra" onClick={() => openForm({ type: "purchase", initial: i.purchase })}>
                              <Icon name="pencil" />
                            </button>
                          </div>
                        </td>
                      </tr>
                        ))}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
              {!filtering && cur.offItems.length > 0 && (
                <div className="filter-summary">
                  <span>
                    {cur.offItems.length} {cur.offItems.length === 1 ? "lançamento fora da fatura" : "lançamentos fora da fatura"} (<b>{brl(offTotal)}</b>) não{" "}
                    {cur.offItems.length === 1 ? "soma" : "somam"} no total de <b>{brl(cur.invoice)}</b>: só {cur.offItems.length === 1 ? "controla" : "controlam"} o que a pessoa deve.
                  </span>
                </div>
              )}
              {!filtering && provisionalCount > 0 && (
                <div className="filter-summary">
                  <span>
                    {provisionalCount} {provisionalCount === 1 ? "compra veio" : "compras vieram"} do banco pelo Open Finance e{" "}
                    {provisionalCount === 1 ? "está provisória" : "estão provisórias"}: ao importar a fatura, cada uma é conferida com a linha real.
                  </span>
                </div>
              )}
              {filtering && items.length > 0 && (
                <div className="filter-summary" aria-live="polite">
                  <span>
                    {items.length} de {all.length} compras · <b>{brl(itemsTotal)}</b> na fatura
                  </span>
                  {contact && (
                    <>
                      <span>
                        {contactName} deve: <b>{brl(contactTotal)}</b>
                      </span>
                      <span>
                        Sua parte nessas compras: <b>{brl(ownTotal)}</b>
                      </span>
                    </>
                  )}
                </div>
              )}
            </section>
          )}
        </>
      )}

      {importing && <ImportStatement onClose={() => setImporting(false)} initialCard={cur?.id} />}

      {archived.length > 0 && (
        <section className="panel" style={{ padding: 20 }}>
          <div className="card-title" style={{ marginBottom: 8 }}>
            Cartões arquivados
          </div>
          {archived.map((c) => (
            <div className="row" key={c.id}>
              <span className="dot" style={{ background: c.color }} />
              <span className="t">
                {c.bank} {c.name}
              </span>
              <button className="btn sm" onClick={() => openForm({ type: "card", initial: c })}>
                Editar
              </button>
            </div>
          ))}
        </section>
      )}
    </>
  );
}

/** Dias até o fechamento da fatura do mês `m` (negativo: já fechou). */
function closingIn(card: { closingDay: number; dueDay: number }, m: number) {
  const closingMonth = card.closingDay < card.dueDay ? m : m - 1;
  const closing = dateInMonth(closingMonth, card.closingDay);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((closing.getTime() - today.getTime()) / 86_400_000);
}

/** Celular: resumo das faturas do mês e um cartão por fatura. Tocar abre o detalhe abaixo. */
function MobileInvoices({
  month,
  cards,
  onPick,
  onImport,
  onNewCard,
}: {
  month: number;
  cards: Card[];
  onPick: (id: string) => void;
  onImport: () => void;
  onNewCard: () => void;
}) {
  const total = cards.reduce((s, c) => s + c.invoice, 0);
  const mName = monthLabel(month).split(" ")[0].toLowerCase();
  return (
    <div className="m-only m-invoices">
      <section className="panel card inv-summary">
        <div className="card-title">Cartões de crédito</div>
        <div className="illus" style={{ top: 14, right: 18 }}>
          <CardArt size={90} />
        </div>
        <div className="inv-total">
          <span className="cur">R$</span> {money(total)}
        </div>
        <div className="label">total das faturas que vencem em {mName}</div>
        <div className="inv-summary-actions">
          <button className="btn sm" onClick={onImport}>
            <Icon name="upload" /> Importar fatura
          </button>
          <button className="btn sm" onClick={onNewCard}>
            <Icon name="plus" /> Novo cartão
          </button>
        </div>
      </section>
      {cards.map((c) => {
        const days = closingIn(c.raw, month);
        const due = dateInMonth(month, c.raw.dueDay);
        const limit = c.raw.limit;
        const used = limit > 0 ? Math.max(0, Math.min(100, ((limit - c.freeLimit) / limit) * 100)) : 0;
        const count = c.items.length;
        return (
          <button key={c.id} className="panel inv-card" style={{ ["--card" as string]: c.color }} onClick={() => onPick(c.id)} aria-label={`Ver fatura ${c.bank} ${c.name}`}>
            <span className="inv-top">
              <CreditCard className="inv-logo" c={{ bank: c.bank, name: "", color: c.color, design: c.design, network: "" }} />
              <span className={`pill ${c.status === "Paga" ? "green" : c.status === "Aberta" ? "blue" : "amber"}`}>{c.status}</span>
              <Icon name="right" className="inv-go" />
            </span>
            <span className="inv-name">
              {c.bank} {c.name}
            </span>
            <span className="label">
              {days > 0 ? `fecha em ${days} dia${days === 1 ? "" : "s"}` : days === 0 ? "fecha hoje" : "fechada"} · vence{" "}
              {String(due.getDate()).padStart(2, "0")} {MONTHS_SHORT[monthNum(month) - 1].toLowerCase()}
            </span>
            <span className="label inv-label">Fatura de {mName}</span>
            <span className="inv-amount">
              <span className="cur">R$</span> {money(c.invoice)}
            </span>
            <span className="label">
              {count} compra{count === 1 ? "" : "s"}
            </span>
            {limit > 0 && (
              <span className="inv-limit">
                <span className="inv-limit-row">
                  <span className="label">Disponível</span>
                  <b style={{ color: c.freeLimit < 0 ? "var(--red)" : "var(--green)" }}>{brl(c.freeLimit)}</b>
                </span>
                <span className="inv-bar">
                  <i style={{ width: `${used}%` }} />
                </span>
                <span className="label">de {brl(limit)}</span>
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
