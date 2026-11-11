"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/AppProvider";
import type { PurchaseData } from "@/components/Forms";
import { Icon } from "@/components/Icons";
import { PurchaseShare, firstName } from "@/components/Share";
import { Avatar, Field, Modal, SearchBox } from "@/components/ui";
import { api } from "@/lib/client";
import { matchesQuery } from "@/lib/search";
import { brl } from "@/lib/money";
import { monthKey, monthLabel } from "@/lib/month";
import { exportInvoicePdf, slug } from "@/lib/pdf-export";

interface ContactItem {
  id: string;
  name: string;
  defaultPercent: number;
  total: number;
  items: { purchase: PurchaseData; day: string; amount: number; part: number; index: number; total: number }[];
}

const COLORS = ["#8b5cf6", "#0891b2", "#db2777", "#65a30d", "#f59e0b", "#2563eb"];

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
      <section className="panel page-head">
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
        </>
      )}

      {form && <ContactForm initial={form.initial} onClose={() => setForm(null)} />}
    </>
  );
}
