"use client";

import { Fragment, useState } from "react";
import Link from "next/link";
import { useApp } from "@/components/AppProvider";
import { CreditCard } from "@/components/CreditCard";
import type { CardData, PurchaseData } from "@/components/Forms";
import { Icon } from "@/components/Icons";
import { ImportStatement } from "@/components/ImportStatement";
import { InvoiceTimeline } from "@/components/InvoiceTimeline";
import { Amount, Avatar, Modal, SearchBox } from "@/components/ui";
import { NO_SHARE, PurchaseShare, firstName, sharePatch, type ShareValue } from "@/components/Share";
import { brl, money, pct } from "@/lib/money";
import { MONTHS_SHORT, dateInMonth, monthKey, monthLabel, monthNum, monthShortLabel } from "@/lib/month";
import { exportInvoicePdf, slug } from "@/lib/pdf-export";
import { contactPart, ownCost, type cardSummary } from "@/lib/finance";
import { matchesQuery } from "@/lib/search";

/** `day`: data da compra (AAAA-MM-DD), usada para agrupar a lista por dia; `time`: "14:32", ou null quando só se sabe o dia */
type Item = { purchase: PurchaseData; day: string; time: string | null; amount: number; index: number; total: number };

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
  const cols = contact ? 7 : 6;
  const [exporting, setExporting] = useState(false);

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
            <section className="panel desk-only" style={{ padding: 20 }}>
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
            <MobileCards
              month={month}
              cards={cards}
              cur={cur}
              onPick={setSel}
              onImport={() => setImporting(true)}
              onNewCard={() => openForm({ type: "card" })}
              all={all}
              items={items}
              contact={contact}
              query={query}
              onQuery={setQuery}
              onWho={setWho}
              totals={{ items: itemsTotal, contact: contactTotal, own: ownTotal }}
              provisionalCount={provisionalCount}
              exporting={exporting}
              onExport={exportPdf}
            />
          )}

          {cur && <InvoiceStats month={month} cur={cur} />}

          {cur && (
            <section className="panel desk-only" style={{ padding: 16 }}>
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
                      <th className="time-col">Hora</th>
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
                        <td className="time-col muted">{i.time ?? ""}</td>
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

/** "10 nov" */
function shortDay(day: string) {
  const [, mo, d] = day.split("-").map(Number);
  return `${d} ${MONTHS_SHORT[mo - 1].toLowerCase()}`;
}
/** "Maria · 50/50" | "Maria · 100%" | "Grupo" | "Só minha" */
function shareChip(p: ShareValue, contacts: { id: string; name: string }[]) {
  if (p.contactId) {
    const c = contacts.find((x) => x.id === p.contactId);
    return `${c ? firstName(c.name) : "Pessoa removida"} · ${p.contactPercent === 100 ? "100%" : "50/50"}`;
  }
  return p.shared ? "Grupo" : "Só minha";
}
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Celular: os cartões do mês num bloco só (escolha, resumo e ações), as próximas faturas numa faixa e as compras em lista. */
function MobileCards({
  month,
  cards,
  cur,
  onPick,
  onImport,
  onNewCard,
  all,
  items,
  contact,
  query,
  onQuery,
  onWho,
  totals,
  provisionalCount,
  exporting,
  onExport,
}: {
  month: number;
  cards: Card[];
  /** cartão escolhido */
  cur: Card;
  onPick: (id: string) => void;
  onImport: () => void;
  onNewCard: () => void;
  /** todos os lançamentos do cartão no mês (na fatura e fora dela) */
  all: Item[];
  /** os que passam nos filtros de texto e de pessoa */
  items: Item[];
  contact: { id: string; name: string } | undefined;
  query: string;
  onQuery: (q: string) => void;
  onWho: (id: string | null) => void;
  totals: { items: number; contact: number; own: number };
  provisionalCount: number;
  exporting: boolean;
  onExport: () => void;
}) {
  const { openForm, person, viewerId, mutate, contacts } = useApp();
  const [dividing, setDividing] = useState<Item | null>(null);
  const owner = person(cur.raw.ownerId);
  const mName = monthLabel(month).split(" ")[0].toLowerCase();
  const filtering = !!contact || query.trim() !== "";

  const parts = invoiceParts(cur, contacts);
  const total = cards.reduce((s, c) => s + c.invoice, 0);
  const days = closingIn(cur.raw, month);
  const limit = cur.raw.limit;
  const used = limit > 0 ? Math.max(0, Math.min(100, ((limit - cur.freeLimit) / limit) * 100)) : 0;

  /** valor da linha: com o filtro de pessoa, a parte dela; sem filtro, o valor no mês */
  const shown = (i: Item) => (contact ? contactPart(i.purchase, i.amount) : i.amount);
  const inInvoice = items.filter((i) => !i.purchase.offInvoice);
  const off = items.filter((i) => i.purchase.offInvoice);

  const row = (i: Item) => {
    const p = i.purchase;
    const part = contactPart(p, i.amount);
    // à direita só o que acrescenta: nada de "sua parte R$ 0,00" nem de repetir o valor inteiro
    const right = p.offInvoice ? "" : contact ? (part !== i.amount ? `de ${brl(i.amount)}` : "") : part > 0 && part < i.amount ? `sua parte ${brl(i.amount - part)}` : "";
    const meta = p.recurring ? "Assinatura" : i.total > 1 ? `Parcela ${i.index} de ${i.total}` : "À vista";
    const chip = shareChip(p, contacts);
    return (
      <div className="fi-item" key={p.id}>
        <button className="fi-main" onClick={() => openForm({ type: "purchase", initial: p })} aria-label={`Editar ${p.description}, ${brl(i.amount)}`}>
          <span className="fi-title">{p.description}</span>
          <span className={`fi-value${p.offInvoice && !contact ? " off" : ""}`}>{brl(shown(i))}</span>
          <Icon name="right" />
        </button>
        <div className="fi-meta">
          {/* fora da fatura a lista não é agrupada por dia: o dia vem junto da hora */}
          <span>{[p.offInvoice ? [shortDay(i.day), i.time].filter(Boolean).join(", ") : i.time, meta].filter(Boolean).join(" · ")}</span>
          {p.provisional && (
            <span className="pill blue" title="Trazida pelo Open Finance. Será conferida quando a fatura for importada.">
              Provisória
            </span>
          )}
          <button className={`fi-chip${p.contactId || p.shared ? " on" : ""}`} onClick={() => setDividing(i)} aria-label={`Divisão de ${p.description}: ${chip}. Alterar`}>
            <span>
              {chip}
              <Icon name="down" />
            </span>
          </button>
          {right && <span className="fi-right">{right}</span>}
        </div>
      </div>
    );
  };

  return (
    <div className="m-only inv-detail">
      <section className="panel card">
        <div className="ci-head">
          <h1 className="card-title">Faturas de {mName}</h1>
          <b>{brl(total)}</b>
        </div>
        <div className="ci-tiles" role="group" aria-label="Escolher cartão">
          {cards.map((c) => {
            const due = dateInMonth(month, c.raw.dueDay);
            return (
              <button key={c.id} className={`ci-tile${c.id === cur.id ? " on" : ""}`} aria-pressed={c.id === cur.id} onClick={() => onPick(c.id)}>
                <span className="ci-tile-top">
                  <CreditCard className="ci-logo" c={{ bank: c.bank, name: "", color: c.color, design: c.design, network: "" }} />
                  <span className={`pill ${statusTone(c.status)}`}>{c.status}</span>
                </span>
                <span className="ci-tile-name">
                  {c.bank} {c.name}
                </span>
                <b>{brl(c.invoice)}</b>
                <small>
                  vence {String(due.getDate()).padStart(2, "0")} {MONTHS_SHORT[monthNum(month) - 1].toLowerCase()}
                </small>
              </button>
            );
          })}
          <button className="ci-tile new" onClick={onNewCard}>
            <Icon name="plus" />
            Novo cartão
          </button>
        </div>
        <div className="label ci-caption">
          {cur.bank} {cur.name} · {days > 0 ? `fecha em ${plural(days, "dia", "dias")}` : days === 0 ? "fecha hoje" : "fechada"} · {plural(cur.items.length, "compra", "compras")}
          {owner && owner.userId !== viewerId ? ` · cartão de ${firstName(owner.name)}` : ""}
          {cur.raw.pluggyAccountId ? " · ligado ao banco" : ""}
        </div>
        {parts.length > 1 && (
          <>
            <PartBar parts={parts} />
            <PartLegend parts={parts} />
          </>
        )}
        {limit > 0 && (
          <>
            <div className="ci-limit">
              <span>Limite disponível</span>
              <span>
                <b className={cur.freeLimit < 0 ? "neg" : ""}>{brl(cur.freeLimit)}</b> de {brl(limit)}
              </span>
            </div>
            <span className="ci-limit-bar" role="img" aria-label={`${pct(used)} do limite usado`}>
              <i style={{ width: `${used}%` }} />
            </span>
          </>
        )}
        <div className="fi-actions">
          <button
            className={`fi-action ${cur.paid ? "done" : "primary"}`}
            disabled={cur.invoice === 0 && !cur.paid}
            onClick={() => mutate("POST", "/api/payments", { kind: "INVOICE", refId: cur.id, month, paid: !cur.paid }, cur.paid ? "Fatura reaberta" : "Fatura marcada como paga")}
          >
            <i>
              <Icon name="check" />
            </i>
            {cur.paid ? "Fatura paga" : "Marcar paga"}
          </button>
          <button className="fi-action" onClick={onImport}>
            <i>
              <Icon name="upload" />
            </i>
            Importar
          </button>
          <button className="fi-action" disabled={items.length === 0 || exporting} onClick={onExport}>
            <i>
              <Icon name="download" />
            </i>
            {exporting ? "Gerando…" : "Exportar PDF"}
          </button>
          <button className="fi-action" onClick={() => openForm({ type: "card", initial: cur.raw })}>
            <i>
              <Icon name="pencil" />
            </i>
            Editar
          </button>
        </div>
      </section>

      {cur.timeline.length > 1 && (
        <section className="panel ci-strip" aria-label="Próximas faturas">
          <h2>Próximas faturas</h2>
          <div className="ci-months">
            {cur.timeline.map((u, k) => (
              <Link
                key={u.month}
                href={`/cartoes?card=${cur.id}&m=${monthKey(u.month)}`}
                className={`ci-month${k === 0 ? " on" : ""}`}
                aria-current={k === 0 ? "true" : undefined}
                aria-label={`Fatura de ${monthShortLabel(u.month)}: ${brl(u.total)}`}
              >
                {MONTHS_SHORT[u.month % 12]}
                <span>{money(u.total)}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="panel fi-list">
        <div className="fi-head">
          <h2 className="card-title">Compras</h2>
          <span className="label">
            {filtering ? `${items.length} de ` : ""}
            {plural(all.length, "lançamento", "lançamentos")}
          </span>
        </div>
        <SearchBox value={query} onChange={onQuery} placeholder="Buscar compra" />
        {contacts.length > 0 && (
          <div className="fi-tabs" role="group" aria-label="Filtrar por pessoa">
            <button className={contact ? "" : "on"} aria-pressed={!contact} onClick={() => onWho(null)}>
              Todas
            </button>
            {contacts.map((c) => (
              <button key={c.id} className={c.id === contact?.id ? "on" : ""} aria-pressed={c.id === contact?.id} onClick={() => onWho(c.id === contact?.id ? null : c.id)}>
                Só {firstName(c.name)}
              </button>
            ))}
          </div>
        )}
        {contact && items.length > 0 && (
          <div className="fi-sum" aria-live="polite">
            <span>{contact.name} deve</span>
            <b>{brl(totals.contact)}</b>
            <span>
              {plural(items.length, "lançamento", "lançamentos")} · {brl(totals.items)} na fatura
            </span>
            <span>Sua parte nessas compras: {brl(totals.own)}</span>
          </div>
        )}
        {!contact && filtering && items.length > 0 && (
          <div className="fi-note" aria-live="polite">
            {items.length} de {plural(all.length, "compra", "compras")} · <b>{brl(totals.items)}</b> na fatura
          </div>
        )}
        {items.length === 0 && (
          <div className="empty">
            {all.length === 0
              ? "Nenhuma compra nesta fatura."
              : contact && !query.trim()
                ? `Nenhuma compra dividida com ${firstName(contact.name)} nesta fatura.`
                : "Nenhuma compra encontrada com esse filtro."}
          </div>
        )}
        {byDay(inInvoice).map(([day, group]) => (
          <Fragment key={day}>
            <div className="fi-day">
              <b>{dayLabel(day)}</b>
              <span>{brl(group.reduce((s, i) => s + shown(i), 0))}</span>
            </div>
            {group.map(row)}
          </Fragment>
        ))}
        {off.length > 0 && (
          <div className="fi-off">
            <div className="fi-off-head">
              <b>Fora da fatura</b>
              <span className="label">{brl(off.reduce((s, i) => s + shown(i), 0))}</span>
            </div>
            <p>
              Não {off.length === 1 ? "soma" : "somam"} no total da fatura. Só {off.length === 1 ? "registra" : "registram"} o que a pessoa deve.
            </p>
            {off.map(row)}
          </div>
        )}
        {!filtering && provisionalCount > 0 && (
          <div className="fi-note">
            {provisionalCount} {provisionalCount === 1 ? "compra veio" : "compras vieram"} do banco pelo Open Finance e {provisionalCount === 1 ? "está provisória" : "estão provisórias"}: ao
            importar a fatura, cada uma é conferida com a linha real.
          </div>
        )}
      </section>

      {dividing && <ShareSheet item={dividing} onClose={() => setDividing(null)} />}
    </div>
  );
}

/** Gaveta "Dividir compra": as opções por extenso, com o valor de cada um. Salva ao escolher. */
function ShareSheet({ item, onClose }: { item: Item; onClose: () => void }) {
  const { contacts, people, mutate } = useApp();
  const p = item.purchase;
  const amount = item.amount;
  const off = p.offInvoice;
  const cur: ShareValue = { shared: p.shared, contactId: p.contactId, contactPercent: p.contactId ? (p.contactPercent === 100 ? 100 : 50) : 0 };
  const same = (v: ShareValue) => v.shared === cur.shared && v.contactId === cur.contactId && v.contactPercent === cur.contactPercent;

  const opts: { title: string; sub: string; value: ShareValue }[] = [{ title: "Só minha", sub: off ? "Sem divisão" : `Você paga ${brl(amount)}`, value: NO_SHARE }];
  if (people.length > 1 || p.shared) opts.push({ title: "Dividir com o grupo", sub: "Entra na divisão da casa", value: { shared: true, contactId: null, contactPercent: 0 } });
  for (const c of contacts) {
    const name = firstName(c.name);
    const half = contactPart({ contactId: c.id, contactPercent: 50 }, amount);
    opts.push({
      title: `Meio a meio com ${c.name}`,
      sub: `${name} deve ${brl(half)}${off ? "" : ` · sua parte ${brl(amount - half)}`}`,
      value: { shared: false, contactId: c.id, contactPercent: 50 },
    });
    opts.push({
      title: `${c.name} paga tudo`,
      sub: `${name} deve ${brl(amount)}${off ? "" : " · você não paga nada"}`,
      value: { shared: false, contactId: c.id, contactPercent: 100 },
    });
  }

  function pick(v: ShareValue) {
    onClose();
    if (!same(v)) void mutate("PATCH", `/api/purchases/${p.id}`, sharePatch(v), "Divisão atualizada");
  }

  return (
    <Modal title="Dividir compra" onClose={onClose}>
      <div className="modal-body">
        <div className="label">
          {p.description} · {brl(amount)}
        </div>
        <div className="share-opts" role="group" aria-label="Como dividir">
          {opts.map((o) => {
            const on = same(o.value);
            return (
              <button key={o.title} className={`share-opt${on ? " on" : ""}`} aria-pressed={on} onClick={() => pick(o.value)}>
                <i>{on && <Icon name="check" />}</i>
                <span>
                  <b>{o.title}</b>
                  <small>{o.sub}</small>
                </span>
              </button>
            );
          })}
        </div>
        <div className="label" style={{ textAlign: "center", paddingBottom: 12 }}>
          A divisão é salva assim que você escolhe.
        </div>
      </div>
    </Modal>
  );
}
const statusTone = (status: string) => (status === "Paga" ? "green" : status === "Aberta" ? "blue" : "amber");

type Part = { label: string; v: number; c: string; sub?: string; tone?: string };

/**
 * De quem é a fatura: sua parte, o que entra na divisão da casa e o que as pessoas de fora devem.
 * O "a receber" conta também os lançamentos fora da fatura (que só registram o que a pessoa deve);
 * eles saem da sua parte, então as três partes continuam somando exatamente o total da fatura.
 */
function invoiceParts(cur: Card, contacts: { id: string; name: string }[]): Part[] {
  const owed = [...cur.items, ...cur.offItems];
  const receber = owed.reduce((s, i) => s + contactPart(i.purchase, i.amount), 0);
  const casa = cur.items.filter((i) => i.purchase.shared && !i.purchase.contactId).reduce((s, i) => s + i.amount, 0);
  const sua = cur.items.reduce((s, i) => s + i.amount, 0) - receber - casa;
  const debtors = [...new Set(owed.filter((i) => contactPart(i.purchase, i.amount) > 0).map((i) => i.purchase.contactId))];
  const debtor = debtors.length === 1 ? contacts.find((c) => c.id === debtors[0]) : undefined;
  return [
    { label: "Sua parte", v: sua, c: "var(--blue)" },
    { label: "Divisão da casa", v: casa, c: "var(--navy)" },
    { label: debtor ? `A receber de ${firstName(debtor.name)}` : "A receber", v: receber, c: "color-mix(in srgb, var(--blue) 50%, var(--panel))" },
  ].filter((p) => p.v > 0);
}

/** Barra única dividida em partes proporcionais ao valor de cada uma. */
function PartBar({ parts }: { parts: Part[] }) {
  const shown = parts.filter((p) => p.v > 0);
  return (
    <div className={`part-bar${shown.length === 0 ? " empty" : ""}`} role="img" aria-label={parts.map((p) => `${p.label} ${brl(p.v)}`).join(", ")}>
      {shown.map((p) => (
        <i key={p.label} style={{ flex: `${p.v} 1 0`, background: p.c }} />
      ))}
    </div>
  );
}

function PartLegend({ parts }: { parts: Part[] }) {
  return (
    <div className="part-legend">
      {parts.map((p) => (
        <div key={p.label}>
          <div className="label">
            <span className="dot" style={{ background: p.c }} />
            {p.label}
          </div>
          <b style={p.tone ? { color: p.tone } : undefined}>{brl(p.v)}</b>
          {p.sub && <small>{p.sub}</small>}
        </div>
      ))}
    </div>
  );
}

/** Web: resumo da fatura escolhida em três cards — o valor, de quem ela é e o limite do cartão numa barra só. */
function InvoiceStats({ month, cur }: { month: number; cur: Card }) {
  const { contacts, openForm } = useApp();
  const mName = monthLabel(month).split(" ")[0].toLowerCase();
  const days = closingIn(cur.raw, month);
  const share = (v: number, base: number) => (base > 0 ? pct((v / base) * 100) : "0%");

  const parts = invoiceParts(cur, contacts);
  const total = parts.reduce((s, p) => s + p.v, 0);

  // fatura atual + parcelas já lançadas nos próximos meses + disponível = limite do cartão
  const limit = cur.raw.limit;
  const current = cur.paid ? 0 : cur.invoice;
  const future = Math.max(0, limit - cur.freeLimit - current);
  const limitParts: Part[] = [
    { label: "Fatura atual", v: current, c: "var(--blue)", sub: cur.paid ? "já paga" : `${share(current, limit)} do limite` },
    { label: "Faturas futuras", v: future, c: "color-mix(in srgb, var(--blue) 50%, var(--panel))", sub: "parcelas já lançadas" },
    {
      label: "Disponível",
      v: cur.freeLimit,
      c: "var(--green)",
      sub: `${share(Math.max(0, cur.freeLimit), limit)} do limite`,
      tone: cur.freeLimit < 0 ? "var(--red)" : "var(--green)",
    },
  ];

  return (
    <div className="inv-stats desk-only">
      <section className="panel istat">
        <div className="istat-head">
          <h2 className="card-title">Fatura de {mName}</h2>
          <span className={`pill ${statusTone(cur.status)}`}>{cur.status}</span>
        </div>
        <div className="istat-amount">
          <Amount cents={cur.invoice} size="lg" />
        </div>
        <div className="label">
          vence {cur.due} · {days > 0 ? `fecha em ${plural(days, "dia", "dias")}` : days === 0 ? "fecha hoje" : "fechada"}
        </div>
      </section>

      <section className="panel istat">
        <div className="istat-head">
          <h2 className="card-title">De quem é a fatura</h2>
        </div>
        <PartBar parts={parts} />
        {parts.length > 0 ? (
          <PartLegend parts={parts.map((p) => ({ ...p, sub: `${share(p.v, total)} da fatura` }))} />
        ) : (
          <div className="label">Nenhuma compra nesta fatura.</div>
        )}
      </section>

      <section className="panel istat">
        <div className="istat-head">
          <h2 className="card-title">Limite do cartão</h2>
          {limit > 0 && (
            <span className="label">
              total <b>{brl(limit)}</b>
            </span>
          )}
        </div>
        {limit > 0 ? (
          <>
            <PartBar parts={limitParts} />
            <PartLegend parts={limitParts} />
          </>
        ) : (
          <div className="istat-empty">
            <span className="label">Cadastre o limite do cartão para ver quanto está comprometido e quanto sobra.</span>
            <button className="btn sm" onClick={() => openForm({ type: "card", initial: cur.raw })}>
              Editar cartão
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
