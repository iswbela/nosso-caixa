"use client";

import { useState } from "react";
import { useApp } from "@/components/AppProvider";
import { CATEGORY_LABEL, type BillData } from "@/components/Forms";
import { Icon } from "@/components/Icons";
import { Avatar, CheckCircle } from "@/components/ui";
import { brl } from "@/lib/money";
import { isActive, monthLabel, monthShortLabel } from "@/lib/month";

type Tab = "month" | "shared" | "personal" | "all";

export function BillsView({ month, bills, paidIds }: { month: number; bills: BillData[]; paidIds: string[] }) {
  const { openForm, person, mutate, viewerId } = useApp();
  const [tab, setTab] = useState<Tab>("month");
  const paid = new Set(paidIds);
  const active = bills.filter((b) => isActive(month, b.startMonth, b.endMonth));
  const list =
    tab === "all"
      ? bills
      : active.filter((b) => (tab === "shared" ? b.shared : tab === "personal" ? !b.shared : true));
  const totalShared = active.filter((b) => b.shared).reduce((s, b) => s + b.amount, 0);
  const totalMine = active.filter((b) => !b.shared && b.payerId === viewerId).reduce((s, b) => s + b.amount, 0);
  const pending = active.filter((b) => !paid.has(b.id)).reduce((s, b) => s + b.amount, 0);

  const recurrence = (b: BillData) =>
    b.endMonth == null
      ? `Todo mês desde ${monthShortLabel(b.startMonth)}`
      : b.endMonth === b.startMonth
        ? `Só ${monthShortLabel(b.startMonth)}`
        : `${monthShortLabel(b.startMonth)} a ${monthShortLabel(b.endMonth)}`;

  return (
    <>
      <section className="panel page-head">
        <div>
          <h1>Contas da casa</h1>
          <p>Contas fixas e avulsas de {monthLabel(month).toLowerCase()}. Marque “conta da casa” para dividir entre todos.</p>
        </div>
        <div className="actions">
          <button className="btn primary" onClick={() => openForm({ type: "bill" })}>
            <Icon name="plus" /> Nova conta
          </button>
        </div>
      </section>

      <div className="grid-3">
        <div className="panel stat">
          <div className="label">Contas da casa no mês</div>
          <div className="v">{brl(totalShared)}</div>
        </div>
        <div className="panel stat">
          <div className="label">Suas contas pessoais</div>
          <div className="v">{brl(totalMine)}</div>
        </div>
        <div className="panel stat">
          <div className="label">Ainda a pagar (grupo)</div>
          <div className="v">{brl(pending)}</div>
        </div>
      </div>

      <section className="panel" style={{ padding: 16 }}>
        <div className="tabs" style={{ marginBottom: 10 }}>
          {(
            [
              ["month", "Este mês"],
              ["shared", "Da casa"],
              ["personal", "Pessoais"],
              ["all", "Todas"],
            ] as [Tab, string][]
          ).map(([k, l]) => (
            <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>
              {l}
            </button>
          ))}
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                {tab !== "all" && <th style={{ width: 36 }}>Paga</th>}
                <th>Conta</th>
                <th>Quem paga</th>
                <th>Categoria</th>
                <th>Vence</th>
                <th>Repetição</th>
                <th className="num">Valor</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.length === 0 && (
                <tr>
                  <td colSpan={8}>
                    <div className="empty">Nenhuma conta por aqui.</div>
                  </td>
                </tr>
              )}
              {list.map((b) => {
                const p = person(b.payerId);
                const isPaid = paid.has(b.id);
                return (
                  <tr key={b.id}>
                    {tab !== "all" && (
                      <td>
                        <CheckCircle
                          on={isPaid}
                          label={isPaid ? "Desmarcar" : "Marcar como paga"}
                          onClick={() => mutate("POST", "/api/payments", { kind: "BILL", refId: b.id, month, paid: !isPaid })}
                        />
                      </td>
                    )}
                    <td>
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <span className="tile-ic" style={{ width: 30, height: 30, borderRadius: 8 }}>
                          <Icon name={b.icon} width={15} height={15} />
                        </span>
                        <div>
                          <div style={{ fontWeight: 600 }}>{b.title}</div>
                          <div className="tags" style={{ marginTop: 3 }}>
                            {b.shared && <span className="pill blue">Da casa</span>}
                            {b.housing && <span className="pill green">Moradia</span>}
                            {b.estimated && <span className="pill amber">≈ estimado</span>}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>
                      {p && (
                        <span className="person">
                          <Avatar name={p.name} color={p.color} />
                          {p.userId === viewerId ? "Você" : p.name}
                        </span>
                      )}
                    </td>
                    <td>{CATEGORY_LABEL[b.category] ?? b.category}</td>
                    <td>dia {String(b.dueDay).padStart(2, "0")}</td>
                    <td className="muted">{recurrence(b)}</td>
                    <td className="num money">{brl(b.amount)}</td>
                    <td>
                      <div className="row-actions">
                        <button className="icon-btn" aria-label="Editar" onClick={() => openForm({ type: "bill", initial: b })}>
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
      </section>
    </>
  );
}
