"use client";

import { useState } from "react";
import { useApp } from "@/components/AppProvider";
import type { PurchaseData } from "@/components/Forms";
import { Icon } from "@/components/Icons";
import { ImportStatement } from "@/components/ImportStatement";
import { BankConnections, type ConnectionItem, type LinkedCard } from "@/components/BankConnections";
import { SplitButton } from "@/components/split/SplitSheet";
import { contactPart, installmentFor } from "@/lib/finance";
import { brl } from "@/lib/money";
import { monthLabel } from "@/lib/month";

interface ImportItem {
  id: string;
  fileName: string;
  format: string;
  cardId: string;
  invoiceMonth: number;
  count: number;
  total: number;
  undone: boolean;
  createdById: string;
  createdLabel: string;
  undoneLabel: string | null;
  purchases: (PurchaseData & { dateLabel: string })[];
}

export function ImportsView({
  imports,
  bank,
}: {
  imports: ImportItem[];
  bank: { enabled: boolean; connections: ConnectionItem[]; linked: LinkedCard[] };
}) {
  const { cards, person, openForm, mutate } = useApp();
  const [importing, setImporting] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function toggle(i: ImportItem) {
    setBusy(i.id);
    await mutate("PATCH", `/api/imports/${i.id}`, { undone: !i.undone }, i.undone ? "Importação refeita: os gastos voltaram" : "Importação desfeita: os gastos saíram das faturas");
    setBusy(null);
  }

  return (
    <>
      <section className="panel page-head">
        <div>
          <h1>Importar fatura</h1>
          <p>Envie a fatura do cartão em CSV ou OFX. Cada fatura entra em um cartão e pode ser desfeita e refeita quando quiser.</p>
        </div>
        <div className="actions">
          <button className="btn primary" onClick={() => setImporting(true)}>
            <Icon name="upload" /> Importar fatura (CSV/OFX)
          </button>
        </div>
      </section>

      <BankConnections {...bank} />

      <section className="panel" style={{ padding: 16 }}>
        <div className="card-title" style={{ padding: "4px 6px 10px" }}>
          Faturas importadas
        </div>
        {imports.length === 0 ? (
          <div className="empty" style={{ padding: 40 }}>
            Nenhuma fatura importada ainda.
            <button className="btn primary" onClick={() => setImporting(true)}>
              Importar a primeira
            </button>
          </div>
        ) : (
          <div className="imp-list">
            {imports.map((i) => {
              const card = cards.find((c) => c.id === i.cardId);
              const by = person(i.createdById);
              const expanded = open === i.id;
              return (
                <div key={i.id} className={`imp${i.undone ? " undone" : ""}`}>
                  <div className="imp-head">
                    <div className="tile-ic">
                      <Icon name="receipt" width={18} height={18} />
                    </div>
                    <div className="imp-info">
                      <div className="imp-title">
                        <b>{i.fileName}</b>
                        <span className={`pill ${i.undone ? "gray" : "green"}`}>{i.undone ? "Desfeita" : "Ativa"}</span>
                      </div>
                      <div className="label">
                        {card?.label ?? "Cartão arquivado"} · fatura de {monthLabel(i.invoiceMonth).toLowerCase()} · {i.purchases.length}{" "}
                        {i.purchases.length === 1 ? "gasto" : "gastos"}
                      </div>
                      <div className="label">
                        Importada em {i.createdLabel}
                        {by ? ` por ${by.name}` : ""}
                        {i.undoneLabel ? ` · desfeita em ${i.undoneLabel}` : ""}
                      </div>
                    </div>
                    <b className="money imp-total">{brl(i.total)}</b>
                    <div className="imp-actions">
                      <button className={`btn sm${i.undone ? " primary" : ""}`} disabled={busy === i.id} onClick={() => toggle(i)}>
                        {i.undone ? "Refazer" : "Desfazer"}
                      </button>
                      <button className="btn sm" onClick={() => setOpen(expanded ? null : i.id)} aria-expanded={expanded}>
                        {expanded ? "Ocultar gastos" : "Ver gastos"} <Icon name={expanded ? "up" : "down"} />
                      </button>
                    </div>
                  </div>

                  {expanded && (
                    <div className="table-wrap">
                      {i.undone && <div className="imp-note">Importação desfeita: estes gastos não estão contando em nenhuma fatura. Clique em Refazer para voltarem.</div>}
                      <table className="table">
                        <thead>
                          <tr>
                            <th>Gasto</th>
                            <th>Data</th>
                            <th>Parcela</th>
                            <th>Dividir com</th>
                            <th className="num">Valor na fatura</th>
                            <th />
                          </tr>
                        </thead>
                        <tbody>
                          {i.purchases.length === 0 && (
                            <tr>
                              <td colSpan={6}>
                                <div className="empty">Os gastos desta importação foram excluídos.</div>
                              </td>
                            </tr>
                          )}
                          {i.purchases.map((p) => {
                            const inst = installmentFor(p, i.invoiceMonth);
                            const amount = inst?.amount ?? p.amount;
                            const part = contactPart(p, amount);
                            return (
                              <tr key={p.id}>
                                <td style={{ fontWeight: 600 }}>{p.description}</td>
                                <td className="muted">{p.dateLabel}</td>
                                <td className="muted">{inst && inst.total > 1 ? `${inst.index}/${inst.total}` : "À vista"}</td>
                                <td>
                                  <SplitButton purchase={p} />
                                </td>
                                <td className="num money">
                                  {brl(amount)}
                                  {part > 0 && <div className="label">a receber: {brl(part)}</div>}
                                </td>
                                <td>
                                  <div className="row-actions">
                                    <button className="icon-btn" aria-label={`Renomear ou editar ${p.description}`} onClick={() => openForm({ type: "purchase", initial: p })}>
                                      <Icon name="pencil" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {importing && <ImportStatement onClose={() => setImporting(false)} />}
    </>
  );
}
