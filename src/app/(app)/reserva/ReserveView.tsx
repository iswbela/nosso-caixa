"use client";

import { useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Icon } from "@/components/Icons";
import { Amount, Avatar, Field, Modal, MoneyInput } from "@/components/ui";
import { brl } from "@/lib/money";

interface Movement {
  id: string;
  userId: string;
  amount: number;
  description: string;
  billId: string | null;
  date: string;
}

export function ReserveView({ goal, total, movements }: { goal: number; total: number; movements: Movement[] }) {
  const { mutate, person, isOwner } = useApp();
  const [modal, setModal] = useState<"in" | "out" | "goal" | null>(null);
  const [amount, setAmount] = useState(0);
  const [desc, setDesc] = useState("");
  const progress = goal > 0 ? Math.min(100, (total / goal) * 100) : 0;

  function open(k: "in" | "out" | "goal") {
    setAmount(k === "goal" ? goal : 0);
    setDesc(k === "in" ? "Depósito" : k === "out" ? "Retirada" : "");
    setModal(k);
  }
  async function save() {
    const ok =
      modal === "goal"
        ? await mutate("PATCH", "/api/groups/current", { reserveGoal: amount }, "Meta atualizada")
        : await mutate("POST", "/api/reserve", { amount: modal === "out" ? -amount : amount, description: desc || "Movimento" }, "Reserva atualizada");
    if (ok) setModal(null);
  }

  return (
    <>
      <section className="panel page-head">
        <div>
          <h1>Nossa reserva</h1>
          <p>O dinheiro guardado pelo grupo. Contas da categoria “Reserva” entram aqui quando marcadas como pagas.</p>
        </div>
        <div className="actions">
          <button className="btn" onClick={() => open("out")}>
            Retirar
          </button>
          <button className="btn primary" onClick={() => open("in")}>
            <Icon name="plus" /> Guardar
          </button>
        </div>
      </section>

      <div className="grid-2">
        <section className="panel card">
          <div className="card-title">Total guardado</div>
          <div style={{ marginTop: 14 }}>
            <Amount cents={total} size="lg" />
          </div>
          <div style={{ marginTop: 18, display: "flex", justifyContent: "space-between" }} className="label">
            <span>{goal > 0 ? `${Math.round(progress)}% da meta` : "Sem meta definida"}</span>
            <span>
              Meta: <b style={{ color: "var(--text)" }}>{brl(goal)}</b>{" "}
              {isOwner && (
                <button className="btn ghost sm" onClick={() => open("goal")}>
                  <Icon name="pencil" /> Editar
                </button>
              )}
            </span>
          </div>
          <div className="progress" style={{ marginTop: 8, height: 14 }}>
            <div style={{ width: `${progress}%` }} />
          </div>
          {goal > total && <div className="label" style={{ marginTop: 10 }}>Faltam {brl(goal - total)} para a meta.</div>}
        </section>

        <section className="panel" style={{ padding: 20 }}>
          <div className="card-title" style={{ marginBottom: 6 }}>
            Movimentações
          </div>
          {movements.length === 0 && <div className="empty">Nenhum movimento ainda.</div>}
          <div style={{ maxHeight: 420, overflowY: "auto" }}>
            {movements.map((m) => {
              const p = person(m.userId);
              return (
                <div className="row" key={m.id}>
                  {p && <Avatar name={p.name} color={p.color} />}
                  <span className="t">
                    {m.description}
                    <span className="label"> · {new Date(m.date).toLocaleDateString("pt-BR")}</span>
                  </span>
                  <span className="money" style={{ color: m.amount < 0 ? "var(--red)" : "var(--green)" }}>
                    {m.amount < 0 ? "− " : "+ "}
                    {brl(Math.abs(m.amount))}
                  </span>
                  <button
                    className="icon-btn"
                    aria-label="Excluir movimento"
                    onClick={() => confirm("Excluir este movimento?") && mutate("DELETE", `/api/reserve/${m.id}`, undefined, "Movimento excluído")}
                  >
                    <Icon name="trash" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {modal && (
        <Modal
          title={modal === "goal" ? "Meta da reserva" : modal === "in" ? "Guardar na reserva" : "Retirar da reserva"}
          onClose={() => setModal(null)}
          footer={
            <>
              <button className="btn" onClick={() => setModal(null)}>
                Cancelar
              </button>
              <button className="btn primary" onClick={save} disabled={amount <= 0 && modal !== "goal"}>
                Salvar
              </button>
            </>
          }
        >
          <div className="modal-body">
            <Field label="Valor">
              <MoneyInput value={amount} onChange={setAmount} autoFocus />
            </Field>
            {modal !== "goal" && (
              <Field label="Descrição">
                <input className="input" value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={120} />
              </Field>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
