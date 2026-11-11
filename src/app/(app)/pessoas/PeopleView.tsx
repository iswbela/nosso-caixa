"use client";

import { Fragment, useState } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/AppProvider";
import type { PurchaseData } from "@/components/Forms";
import { Icon } from "@/components/Icons";
import { PurchaseShare, firstName } from "@/components/Share";
import { Avatar, Field, Modal, SearchBox } from "@/components/ui";
import { api } from "@/lib/client";
import { matchesQuery } from "@/lib/search";
import { brl } from "@/lib/money";
import { MONTHS_SHORT, monthKey, monthLabel } from "@/lib/month";
import { exportInvoicePdf, slug } from "@/lib/pdf-export";

interface ContactItem {
  id: string;
  name: string;
  defaultPercent: number;
  total: number;
  items: { purchase: PurchaseData; day: string; amount: number; part: number; index: number; total: number }[];
}

const COLORS = ["#8b5cf6", "#0891b2", "#db2777", "#65a30d", "#f59e0b", "#2563eb"];

type Item = ContactItem["items"][number];

const MONTH_NAMES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

/** "25 de Outubro" (com o ano quando não é o ano corrente), igual à fatura do cartão */
function dayLabel(day: string) {
  const [y, mo, d] = day.split("-").map(Number);
  const label = `${d} de ${MONTH_NAMES[mo - 1]}`;
  return y === new Date().getFullYear() ? label : `${label} de ${y}`;
}
function shortDay(day: string) {
  const [, mo, d] = day.split("-").map(Number);
  return `${d} ${MONTHS_SHORT[mo - 1].toLowerCase()}`;
}
/** Agrupa os gastos por dia, do mais recente para o mais antigo. */
function byDay(items: Item[]) {
  const groups = new Map<string, Item[]>();
  for (const i of [...items].sort((a, b) => b.day.localeCompare(a.day))) {
    const g = groups.get(i.day);
    if (g) g.push(i);
    else groups.set(i.day, [i]);
  }
  return [...groups];
}
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const sumPart = (items: Item[]) => items.reduce((s, i) => s + i.part, 0);

function ContactForm({ initial, onClose }: { initial?: ContactItem; onClose: () => void }) {
  const router = useRouter();
  const { toast } = useApp();
  const [name, setName] = useState(initial?.name ?? "");
  const [percent, setPercent] = useState(initial?.defaultPercent ?? 50);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(method: string, url: string, data: unknown, ok: string) {
    setBusy(true);
    setError(null);
    try {
      await api(method, url, data);
      router.refresh();
      onClose();
      toast(ok);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function submit(e: React.FormEvent) {
    e.preventDefault();
    const data = { name, defaultPercent: percent };
    if (initial) run("PATCH", `/api/contacts/${initial.id}`, data, "Pessoa atualizada");
    else run("POST", "/api/contacts", data, "Pessoa cadastrada");
  }

  return (
    <Modal
      title={initial ? "Editar pessoa" : "Nova pessoa"}
      onClose={onClose}
      footer={
        <>
          {initial && (
            <button
              type="button"
              className="btn danger ghost"
              style={{ marginRight: "auto" }}
              disabled={busy}
              onClick={() =>
                confirm(`Excluir ${initial.name}? Os gastos continuam nos cartões, só deixam de ser divididos com essa pessoa.`) &&
                run("DELETE", `/api/contacts/${initial.id}`, undefined, "Pessoa excluída")
              }
            >
              Excluir
            </button>
          )}
          <button type="button" className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" form="nc-contact" className="btn primary" disabled={busy}>
            {busy ? "Salvando…" : "Salvar"}
          </button>
        </>
      }
    >
      <form id="nc-contact" className="modal-body" onSubmit={submit}>
        {error && <div className="error">{error}</div>}
        <Field label="Nome" hint="É por este nome que o chat reconhece a pessoa: “mcdonalds 47 hj maria clara”.">
          <input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Maria Clara" required maxLength={60} />
        </Field>
        <Field label="Divisão padrão" hint="Vale quando você não diz a divisão. Dá para mudar em cada gasto.">
          <select className="input" value={percent} onChange={(e) => setPercent(Number(e.target.value))}>
            <option value={50}>Meio a meio (50/50)</option>
            <option value={100}>100%: o gasto é todo da pessoa</option>
          </select>
        </Field>
      </form>
    </Modal>
  );
}

/** Celular: as pessoas em blocos (escolha e quanto cada uma deve) e os gastos da escolhida em lista, por dia. */
function MobilePeople({
  month,
  contacts,
  total,
  exporting,
  onExport,
  onNew,
  onEdit,
}: {
  month: number;
  contacts: ContactItem[];
  total: number;
  exporting: string | null;
  onExport: (c: ContactItem, items: Item[], query: string) => void;
  onNew: () => void;
  onEdit: (c: ContactItem) => void;
}) {
  const { cards, openForm } = useApp();
  const [picked, setPicked] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const cur = contacts.find((c) => c.id === picked) ?? contacts[0];
  const name = firstName(cur.name);
  const mName = monthLabel(month).split(" ")[0].toLowerCase();
  const items = cur.items.filter((i) => matchesQuery(i.purchase.description, query));
  const filtering = query.trim() !== "";
  const inInvoice = items.filter((i) => !i.purchase.offInvoice);
  const off = items.filter((i) => i.purchase.offInvoice);

  const row = (i: Item) => {
    const p = i.purchase;
    const installments = !p.recurring && i.total > 1;
    const meta = p.recurring ? "Assinatura" : installments ? `${i.index} de ${i.total}` : "À vista";
    // à direita só o que acrescenta: a compra inteira no parcelado, o valor cheio quando a pessoa paga só uma parte
    const right = installments ? `total ${brl(p.amount)}` : i.part !== i.amount ? `de ${brl(i.amount)}` : "";
    const full = p.contactPercent === 100;
    return (
      <div className="fi-item" key={p.id}>
        <button className="fi-main" onClick={() => openForm({ type: "purchase", initial: p })} aria-label={`Editar ${p.description}, ${brl(i.part)}`}>
          <span className="fi-title">{p.description}</span>
          <span className="fi-value">{brl(i.part)}</span>
          <Icon name="right" />
        </button>
        <div className="fi-meta">
          <span>
            {cards.find((k) => k.id === p.cardId)?.label ?? "Cartão arquivado"} · {meta}
            {p.offInvoice ? ` · ${shortDay(i.day)}` : ""}
          </span>
          <span className={`pp-chip${full ? " on" : ""}`}>{full ? `100% ${name}` : "Meio a meio"}</span>
          {right && <span className="fi-right">{right}</span>}
        </div>
      </div>
    );
  };

  return (
    <div className="m-only pp">
      <section className="panel card">
        <div className="ci-head">
          <h1 className="card-title">Pessoas</h1>
          {contacts.length > 1 && (
            <span className="label">
              a receber em {mName} <b>{brl(total)}</b>
            </span>
          )}
        </div>
        <div className="ci-tiles" role="group" aria-label="Escolher pessoa">
          {contacts.map((c, idx) => (
            <button
              key={c.id}
              className={`ci-tile${c.id === cur.id ? " on" : ""}`}
              aria-pressed={c.id === cur.id}
              onClick={() => {
                setPicked(c.id);
                setQuery("");
              }}
            >
              <Avatar name={c.name} color={COLORS[idx % COLORS.length]} size="lg" />
              <span className="ci-tile-name">{c.name}</span>
              <b>{brl(c.total)}</b>
              <small>{plural(c.items.length, "gasto", "gastos")}</small>
            </button>
          ))}
          <button className="ci-tile new" onClick={onNew}>
            <Icon name="plus" />
            Nova pessoa
          </button>
        </div>
      </section>

      <section className="panel fi-list">
        <div className="pp-head">
          <div>
            <h2 className="card-title">Gastos de {name}</h2>
            <span className="label">
              {filtering ? `${items.length} de ` : ""}
              {plural(cur.items.length, "lançamento", "lançamentos")} · divisão padrão {cur.defaultPercent === 100 ? "100%" : "meio a meio"}
            </span>
          </div>
          <button className="pp-icon" disabled={items.length === 0 || exporting === cur.id} onClick={() => onExport(cur, items, query)} aria-label={`Exportar PDF dos gastos de ${cur.name}`}>
            <Icon name="download" />
          </button>
          <button className="pp-icon" onClick={() => onEdit(cur)} aria-label={`Editar ${cur.name}`}>
            <Icon name="pencil" />
          </button>
        </div>
        {cur.items.length === 0 ? (
          <div className="empty">Nenhum gasto dividido com {name} nas faturas deste mês.</div>
        ) : (
          <>
            <SearchBox value={query} onChange={setQuery} placeholder={`Filtrar gastos de ${name}`} />
            {filtering && items.length > 0 && (
              <div className="fi-note" aria-live="polite">
                {name} deve nesses gastos <b>{brl(sumPart(items))}</b>
              </div>
            )}
            {items.length === 0 && <div className="empty">Nenhum gasto encontrado com esse filtro.</div>}
            {byDay(inInvoice).map(([day, group]) => (
              <Fragment key={day}>
                <div className="fi-day">
                  <b>{dayLabel(day)}</b>
                  <span>{brl(sumPart(group))}</span>
                </div>
                {group.map(row)}
              </Fragment>
            ))}
            {off.length > 0 && (
              <div className="fi-off">
                <div className="fi-off-head">
                  <b>Fora da fatura</b>
                  <span className="label">{brl(sumPart(off))}</span>
                </div>
                <p>
                  Não {off.length === 1 ? "soma" : "somam"} na fatura, mas {off.length === 1 ? "entra" : "entram"} no que {name} deve.
                </p>
                {off.map(row)}
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}

export function PeopleView({ month, contacts }: { month: number; contacts: ContactItem[] }) {
  const { cards, openForm, toast } = useApp();
  const [form, setForm] = useState<{ initial?: ContactItem } | null>(null);
  const [queries, setQueries] = useState<Record<string, string>>({});
  const [exporting, setExporting] = useState<string | null>(null);
  const total = contacts.reduce((s, c) => s + c.total, 0);

  /** Exporta os gastos da pessoa que estão na tabela (respeita o filtro de texto). */
  async function exportPdf(c: ContactItem, items: ContactItem["items"], query: string) {
    setExporting(c.id);
    try {
      const name = firstName(c.name);
      await exportInvoicePdf({
        title: `Gastos de ${c.name}`,
        subtitle: `Faturas de ${monthLabel(month)}${query.trim() ? ` · filtro "${query.trim()}"` : ""}`,
        fileName: slug(`gastos ${c.name} ${monthKey(month)}`),
        partLabel: `Parte de ${name}`,
        rows: items.map((i) => ({
          description: i.purchase.description,
          day: i.day,
          installment: i.purchase.recurring ? "Assinatura" : i.total > 1 ? `${i.index}/${i.total}` : "À vista",
          amount: i.amount,
          part: i.part,
          offInvoice: i.purchase.offInvoice,
        })),
        totals: [
          ["Total na fatura", brl(items.reduce((s, i) => s + (i.purchase.offInvoice ? 0 : i.amount), 0))],
          [`${name} deve`, brl(items.reduce((s, i) => s + i.part, 0))],
        ],
      });
    } catch {
      toast("Não foi possível gerar o PDF");
    } finally {
      setExporting(null);
    }
  }

  return (
    <>
      <section className={`panel page-head${contacts.length > 0 ? " desk-only" : ""}`}>
        <div>
          <h1>Pessoas</h1>
          <p>Pessoas de fora do grupo com quem você divide gastos do cartão, e quanto cada uma deve em {monthLabel(month).toLowerCase()}.</p>
        </div>
        <div className="actions">
          <button className="btn primary" onClick={() => setForm({})}>
            <Icon name="plus" /> Nova pessoa
          </button>
        </div>
      </section>

      {contacts.length === 0 ? (
        <section className="panel">
          <div className="empty" style={{ padding: 48 }}>
            Nenhuma pessoa cadastrada. Cadastre alguém para dividir gastos pelo chat, na importação da fatura ou em cada compra.
            <button className="btn primary" onClick={() => setForm({})}>
              Cadastrar pessoa
            </button>
          </div>
        </section>
      ) : (
        <>
          <MobilePeople month={month} contacts={contacts} total={total} exporting={exporting} onExport={exportPdf} onNew={() => setForm({})} onEdit={(c) => setForm({ initial: c })} />
          <div className="desk-only pp-web">
          {contacts.length > 1 && (
            <section className="panel stat">
              <div className="label">A receber de todas as pessoas em {monthLabel(month).toLowerCase()}</div>
              <div className="v">{brl(total)}</div>
            </section>
          )}
          {contacts.map((c, idx) => {
            const query = queries[c.id] ?? "";
            const items = c.items.filter((i) => matchesQuery(i.purchase.description, query));
            const filtering = query.trim() !== "";
            return (
              <section key={c.id} className="panel" style={{ padding: 16 }}>
                <div className="contact-head">
                  <Avatar name={c.name} color={COLORS[idx % COLORS.length]} size="lg" />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <b>{c.name}</b>
                    <div className="label">Divisão padrão: {c.defaultPercent === 100 ? "100% da pessoa" : "meio a meio (50/50)"}</div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div className="label">{firstName(c.name)} deve neste mês</div>
                    <b className="money" style={{ fontSize: 18 }}>
                      {brl(c.total)}
                    </b>
                  </div>
                  <button className="btn sm" disabled={items.length === 0 || exporting === c.id} onClick={() => exportPdf(c, items, query)}>
                    <Icon name="download" /> {exporting === c.id ? "Gerando…" : "Exportar PDF"}
                  </button>
                  <button className="icon-btn" aria-label={`Editar ${c.name}`} onClick={() => setForm({ initial: c })}>
                    <Icon name="pencil" />
                  </button>
                </div>
                {c.items.length === 0 ? (
                  <div className="empty">Nenhum gasto dividido com {firstName(c.name)} nas faturas deste mês.</div>
                ) : (
                  <>
                    <div className="table-filters" style={{ paddingTop: 12 }}>
                      <SearchBox value={query} onChange={(v) => setQueries((q) => ({ ...q, [c.id]: v }))} placeholder={`Filtrar gastos de ${firstName(c.name)}`} />
                    </div>
                    <div className="table-wrap">
                      <table className="table">
                        <thead>
                          <tr>
                            <th>Gasto</th>
                            <th>Cartão</th>
                            <th>Parcela</th>
                            <th>Divisão</th>
                            <th className="num">Valor</th>
                            <th className="num">Parte de {firstName(c.name)}</th>
                            <th />
                          </tr>
                        </thead>
                        <tbody>
                          {items.length === 0 && (
                            <tr>
                              <td colSpan={7}>
                                <div className="empty">Nenhum gasto encontrado com esse filtro.</div>
                              </td>
                            </tr>
                          )}
                          {items.map((i) => (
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
                              </td>
                              <td className="muted">{cards.find((k) => k.id === i.purchase.cardId)?.label ?? "Cartão arquivado"}</td>
                              <td className="muted">{i.purchase.recurring ? "Assinatura" : i.total > 1 ? `${i.index}/${i.total}` : "À vista"}</td>
                              <td>
                                <PurchaseShare purchase={i.purchase} />
                              </td>
                              <td className="num muted">{brl(i.amount)}</td>
                              <td className="num money">{brl(i.part)}</td>
                              <td>
                                <div className="row-actions">
                                  <button className="icon-btn" aria-label={`Editar ${i.purchase.description}`} onClick={() => openForm({ type: "purchase", initial: i.purchase })}>
                                    <Icon name="pencil" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {filtering && items.length > 0 && (
                      <div className="filter-summary" aria-live="polite">
                        <span>
                          {items.length} de {c.items.length} gastos · <b>{brl(items.reduce((s, i) => s + (i.purchase.offInvoice ? 0 : i.amount), 0))}</b> na fatura
                        </span>
                        <span>
                          {firstName(c.name)} deve nesses gastos: <b>{brl(items.reduce((s, i) => s + i.part, 0))}</b>
                        </span>
                      </div>
                    )}
                  </>
                )}
              </section>
            );
          })}
          </div>
        </>
      )}

      {form && <ContactForm initial={form.initial} onClose={() => setForm(null)} />}
    </>
  );
}
