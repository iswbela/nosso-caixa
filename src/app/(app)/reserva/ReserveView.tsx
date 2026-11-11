"use client";

import { useState } from "react";
import Link from "next/link";
import { useApp } from "@/components/AppProvider";
import { Icon } from "@/components/Icons";
import { Amount, Avatar, Field, Modal, MoneyInput } from "@/components/ui";
import { brl } from "@/lib/money";
import { monthLabel } from "@/lib/month";
import { PLAN_MAX_MONTHS } from "@/lib/plan";
import type { BoxLite } from "@/lib/plan-data";

interface Movement {
  id: string;
  userId: string;
  amount: number;
  description: string;
  billId: string | null;
  boxId: string | null;
  date: string;
}

type ModalKind = "in" | "out" | "goal" | "box";

export function ReserveView({ goal, total, movements, boxes, thisMonth }: { goal: number; total: number; movements: Movement[]; boxes: BoxLite[]; thisMonth: number }) {
  const { mutate, person, isOwner } = useApp();
  const [modal, setModal] = useState<ModalKind | null>(null);
  const [amount, setAmount] = useState(0);
  const [desc, setDesc] = useState("");
  /** caixinha do movimento ("" = reserva geral) ou a caixinha em edição */
  const [boxId, setBoxId] = useState("");
  const [boxTarget, setBoxTarget] = useState<number | null>(null);
  const inBoxes = boxes.reduce((s, b) => s + b.balance, 0);
  const general = total - inBoxes;
  const progress = goal > 0 ? Math.min(100, Math.max(0, (general / goal) * 100)) : 0;
  const boxName = (id: string | null) => boxes.find((b) => b.id === id)?.name;

  function open(k: "in" | "out" | "goal", box = "") {
    setAmount(k === "goal" ? goal : 0);
    setDesc(k === "in" ? "Depósito" : k === "out" ? "Retirada" : "");
    setBoxId(box);
    setModal(k);
  }
  function openBox(b?: BoxLite) {
    setBoxId(b?.id ?? "");
    setDesc(b?.name ?? "");
    setAmount(b?.goal ?? 0);
    setBoxTarget(b?.targetMonth ?? null);
    setModal("box");
  }
  async function save() {
    let ok = false;
    if (modal === "goal") ok = await mutate("PATCH", "/api/groups/current", { reserveGoal: amount }, "Meta atualizada");
    else if (modal === "box") {
      const data = { name: desc, goal: amount, targetMonth: boxTarget };
      ok = boxId ? await mutate("PATCH", `/api/reserve/boxes/${boxId}`, data, "Caixinha atualizada") : await mutate("POST", "/api/reserve/boxes", data, "Caixinha criada");
    } else {
      ok = await mutate("POST", "/api/reserve", { amount: modal === "out" ? -amount : amount, description: desc || "Movimento", boxId: boxId || null }, "Reserva atualizada");
    }
    if (ok) setModal(null);
  }
  function removeBox(b: BoxLite) {
    const note = b.balance !== 0 ? ` Os ${brl(b.balance)} guardados voltam para a reserva geral.` : "";
    if (confirm(`Excluir a caixinha ${b.name}?${note}`)) mutate("DELETE", `/api/reserve/boxes/${b.id}`, undefined, "Caixinha excluída");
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

      <section className="panel" style={{ padding: 20 }}>
        <div className="card-title" style={{ justifyContent: "space-between", marginBottom: 14 }}>
          <span>
            Caixinhas <span className="sub">· partes da reserva separadas para um objetivo</span>
          </span>
          <button className="btn sm" onClick={() => openBox()}>
            <Icon name="plus" /> Nova caixinha
          </button>
        </div>
        {boxes.length === 0 ? (
          <div className="empty">
            <span style={{ maxWidth: 420 }}>Separe um pedaço da reserva para uma viagem ou uma compra. Cada caixinha pode ter um planejamento que mostra como chegar lá.</span>
          </div>
        ) : (
          <div className="plan-cards">
            {boxes.map((b) => {
              const pct = b.goal > 0 ? Math.min(100, Math.max(0, (b.balance / b.goal) * 100)) : 0;
              return (
                <div key={b.id} className="plan-item">
                  <div className="card-title" style={{ justifyContent: "space-between" }}>
                    <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>{b.name}</span>
                    <span className="row-actions">
                      <button className="icon-btn" aria-label={`Editar a caixinha ${b.name}`} onClick={() => openBox(b)}>
                        <Icon name="pencil" />
                      </button>
                      <button className="icon-btn" aria-label={`Excluir a caixinha ${b.name}`} onClick={() => removeBox(b)}>
                        <Icon name="trash" />
                      </button>
                    </span>
                  </div>
                  <Amount cents={b.balance} size="md" />
                  <div className="label">
                    {b.goal > 0 ? `${Math.round(pct)}% de ${brl(b.goal)}` : "Sem meta definida"}
                    {b.targetMonth != null ? ` · para ${monthLabel(b.targetMonth)}` : ""}
                  </div>
                  {b.goal > 0 && (
                    <div className="progress">
                      <div style={{ width: `${pct}%` }} />
                    </div>
                  )}
                  <div className="box-actions">
                    <button className="btn sm primary" onClick={() => open("in", b.id)}>
                      Guardar
                    </button>
                    <button className="btn sm" onClick={() => open("out", b.id)}>
                      Retirar
                    </button>
                    {b.planId ? (
                      <Link className="btn sm ghost" href={`/planejamento/${b.planId}`} style={{ color: "var(--blue)" }}>
                        <Icon name="target" /> Ver plano
                      </Link>
                    ) : b.planId === null ? (
                      <Link className="btn sm ghost" href={`/planejamento/novo?caixinha=${b.id}`} style={{ color: "var(--blue)" }}>
                        <Icon name="target" /> Planejar como chegar lá
                      </Link>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <div className="grid-2">
        <section className="panel card">
          <div className="card-title">Total guardado</div>
          <div style={{ marginTop: 14 }}>
            <Amount cents={total} size="lg" />
          </div>
          {boxes.length > 0 && (
            <div className="label" style={{ marginTop: 6 }}>
              {brl(inBoxes)} em caixinhas · {brl(general)} na reserva geral
            </div>
          )}
          <div style={{ marginTop: 18, display: "flex", justifyContent: "space-between" }} className="label">
            <span>{goal > 0 ? `${Math.round(progress)}% da meta${boxes.length > 0 ? " da reserva geral" : ""}` : "Sem meta definida"}</span>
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
          {goal > general && <div className="label" style={{ marginTop: 10 }}>Faltam {brl(goal - general)} para a meta.</div>}
        </section>

        <section className="panel" style={{ padding: 20 }}>
          <div className="card-title" style={{ marginBottom: 6 }}>
            Movimentações
          </div>
          {movements.length === 0 && <div className="empty">Nenhum movimento ainda.</div>}
          <div style={{ maxHeight: 420, overflowY: "auto" }}>
            {movements.map((m) => {
              const p = person(m.userId);
              const bn = boxName(m.boxId);
              return (
                <div className="row" key={m.id}>
                  {p && <Avatar name={p.name} color={p.color} />}
                  <span className="t">
                    {m.description}
                    <span className="label"> · {new Date(m.date).toLocaleDateString("pt-BR")}</span>
                  </span>
                  {bn && <span className="pill blue">{bn}</span>}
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
          title={
            modal === "goal" ? "Meta da reserva" : modal === "box" ? (boxId ? "Editar caixinha" : "Nova caixinha") : modal === "in" ? "Guardar na reserva" : "Retirar da reserva"
          }
          onClose={() => setModal(null)}
          footer={
            <>
              <button className="btn" onClick={() => setModal(null)}>
                Cancelar
              </button>
              <button className="btn primary" onClick={save} disabled={modal === "box" ? !desc.trim() : amount <= 0 && modal !== "goal"}>
                Salvar
              </button>
            </>
          }
        >
          <div className="modal-body">
            {modal === "box" && (
              <Field label="Nome">
                <input className="input" value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={60} placeholder="Ex.: Viagem de julho" autoFocus />
              </Field>
            )}
            <Field label={modal === "box" ? "Meta (opcional)" : "Valor"}>
              <MoneyInput value={amount} onChange={setAmount} autoFocus={modal !== "box"} />
            </Field>
            {modal === "box" && (
              <Field label="Para quando (opcional)">
                <select className="input" value={boxTarget ?? ""} onChange={(e) => setBoxTarget(e.target.value ? Number(e.target.value) : null)}>
                  <option value="">Sem data</option>
                  {boxTarget != null && (boxTarget < thisMonth || boxTarget > thisMonth + PLAN_MAX_MONTHS) && <option value={boxTarget}>{monthLabel(boxTarget)}</option>}
                  {Array.from({ length: PLAN_MAX_MONTHS + 1 }, (_, k) => thisMonth + k).map((m) => (
                    <option key={m} value={m}>
                      {monthLabel(m)}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            {(modal === "in" || modal === "out") && (
              <>
                {boxes.length > 0 && (
                  <Field label={modal === "in" ? "Guardar em" : "Retirar de"}>
                    <select className="input" value={boxId} onChange={(e) => setBoxId(e.target.value)}>
                      <option value="">Reserva geral</option>
                      {boxes.map((b) => (
                        <option key={b.id} value={b.id}>
                          Caixinha {b.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                )}
                <Field label="Descrição">
                  <input className="input" value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={120} />
                </Field>
              </>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
