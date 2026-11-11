"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/AppProvider";
import { Icon } from "@/components/Icons";
import { Amount, Field, Modal, MoneyInput, Switch } from "@/components/ui";
import { api } from "@/lib/client";
import { brl } from "@/lib/money";
import { monthLabel, monthShortLabel, MONTHS } from "@/lib/month";
import { monthlyToGoal, planChanges, projectPlan, snapshotOf, type BasisMonth } from "@/lib/plan";
import type { BoxLite, PlanLite } from "@/lib/plan-data";
import { brl0, PlanChart } from "./PlanChart";

export function PlanView({ plan, basis, m0, box, members }: { plan: PlanLite; basis: BasisMonth[]; m0: number; box: BoxLite | null; members: number }) {
  const router = useRouter();
  const { mutate, toast } = useApp();
  const [countLikely, setCountLikely] = useState(plan.countLikely);
  const [selected, setSelected] = useState(plan.targetMonth);
  const [deposit, setDeposit] = useState<number | null>(null);

  const proj = useMemo(() => projectPlan(basis, plan), [basis, plan]);
  const snap = useMemo(() => snapshotOf(proj), [proj]);
  const changes = useMemo(() => planChanges(plan.snapshot, snap), [plan.snapshot, snap]);
  const hasLikely = proj.totals.extraLikely > 0;
  const total = countLikely ? proj.withLikely : proj.certain;
  const plural = plan.scope === "GROUP" && members > 1;
  const monthsLeft = plan.targetMonth - m0;
  const edit = (step: number) => `/planejamento/novo?editar=${plan.id}&passo=${step}`;

  // Primeira vez que o plano é visto: guarda a projeção para comparar nas próximas.
  const snapKey = JSON.stringify(snap);
  useEffect(() => {
    if (!plan.snapshot) api("PATCH", `/api/plans/${plan.id}`, { snapshot: JSON.parse(snapKey) }).catch(() => {});
  }, [plan.id, plan.snapshot, snapKey]);

  function toggleLikely(v: boolean) {
    setCountLikely(v);
    api("PATCH", `/api/plans/${plan.id}`, { countLikely: v }).catch((e) => toast((e as Error).message));
  }
  async function remove() {
    if (!confirm(`Excluir o plano ${plan.name}?${box ? " A caixinha continua na reserva." : ""}`)) return;
    if (await mutate("DELETE", `/api/plans/${plan.id}`, undefined, "Plano excluído")) router.push("/planejamento");
  }

  // Caixinha
  const goal = box ? box.goal || plan.cost || 0 : 0;
  const perMonth = box ? monthlyToGoal(goal, box.balance, Math.max(m0, plan.startMonth), plan.targetMonth) : 0;
  const progress = goal > 0 && box ? Math.min(100, Math.max(0, (box.balance / goal) * 100)) : 0;
  const future = proj.months.filter((m) => m.month >= m0);
  const avgSurplus = future.length ? Math.round(future.reduce((s, m) => s + m.income + m.extraCertain + m.others - m.bills - m.cards - m.estimate - m.oneOff, 0) / future.length) : 0;

  const cols = proj.months.map((m) => ({
    month: m.month,
    value: m.balance,
    likely: m.likely,
    sub: `${m.closed ? "fatura real" : "parcelas"} ${brl0(m.cards).replace("R$ ", "")}`,
    note: [...plan.extras.filter((e) => e.month === m.month).map((e) => `+ ${e.label}`), ...plan.oneOffs.filter((o) => o.month === m.month).map((o) => `− ${o.label}`)].join(", ") || undefined,
  }));

  const real = { tag: "Real", cls: "green" };
  const answer = { tag: "Sua resposta", cls: "blue" };
  const rows: { label: string; value: number; tag: string; cls: string; off?: boolean }[] = [
    { label: "Já separado no início do plano", value: proj.saved, ...answer },
    { label: `Salários · ${proj.months.length} ${proj.months.length === 1 ? "mês" : "meses"}`, value: proj.totals.income, ...real },
    { label: "Entradas certas", value: proj.totals.extraCertain, ...answer },
    { label: "Entradas prováveis", value: proj.totals.extraLikely, ...answer, off: !countLikely },
    { label: "Faturas dos cartões", value: -proj.totals.cards, ...real },
    { label: "A receber de outras pessoas", value: proj.totals.others, tag: "A receber", cls: "amber" },
    { label: "Contas da casa e pessoais", value: -proj.totals.bills, ...real },
    { label: "Compras novas ainda por fazer", value: -proj.totals.estimate, ...answer },
    { label: "Gastos pontuais", value: -proj.totals.oneOffs, ...answer },
  ].filter((r) => r.value !== 0);

  const answers = [
    { q: "Quanto vai custar?", a: plan.cost != null ? brl(plan.cost) : "Ainda não sei", step: 1 },
    { q: "Já separado", a: brl(plan.saved) + (box ? ` · caixinha ${box.name}` : ""), step: 2 },
    { q: "Gasto mensal com compras novas", a: brl(plan.monthlySpend), step: 3 },
    { q: "Meses fora da média", a: plan.oneOffs.length ? plan.oneOffs.map((o) => `${o.label} (${monthShortLabel(o.month)})`).join(", ") : "Nenhum", step: 3 },
    {
      q: "Dinheiro extra",
      a: plan.extras.length ? plan.extras.map((e) => `${e.label} em ${monthShortLabel(e.month)} (${e.certain ? "certo" : "provável"})`).join(", ") : "Nenhum",
      step: 4,
    },
  ];

  return (
    <>
      <section className="panel page-head">
        <div>
          <p style={{ marginTop: 0, marginBottom: 4 }}>
            Planejamento · {monthLabel(plan.targetMonth)} ·{" "}
            {monthsLeft > 0 ? (monthsLeft === 1 ? "falta 1 mês" : `faltam ${monthsLeft} meses`) : monthsLeft === 0 ? "é este mês" : "mês já passou"}
            {plan.scope === "ME" && members > 1 ? " · só meu" : ""}
          </p>
          <h1>{plan.name}</h1>
          <p style={{ color: "var(--green)", fontWeight: 600 }}>Calculado agora com as faturas, salários e contas lançados</p>
        </div>
        <div className="actions">
          <Link className="btn" href={edit(1)}>
            <Icon name="pencil" /> Rever respostas
          </Link>
          <button className="btn danger" onClick={remove}>
            <Icon name="trash" /> Excluir
          </button>
        </div>
      </section>

      <div className="plan-hero">
        <section className="panel card main-num">
          <div>
            <div className="label">
              Em {MONTHS[plan.targetMonth % 12].toLowerCase()} {plural ? "vocês devem" : "você deve"} ter
            </div>
            <div style={{ marginTop: 6, color: total < 0 ? "var(--red)" : undefined }}>
              <Amount cents={total} size="xl" />
            </div>
          </div>
          <div className="plan-tiles">
            {plan.cost != null && plan.cost > 0 && (
              <div className={total >= plan.cost ? "ok" : "short"}>
                <span className="label">Depois dos {brl(plan.cost)} de {plan.name}</span>
                <b>{total >= plan.cost ? `sobram ${brl(total - plan.cost)}` : `faltam ${brl(plan.cost - total)}`}</b>
              </div>
            )}
            {hasLikely && (
              <div>
                <span className="label">{countLikely ? "Só com o que é certo" : "Se as entradas prováveis vierem"}</span>
                <b>{brl(countLikely ? proj.certain : proj.withLikely)}</b>
              </div>
            )}
          </div>
          {hasLikely && <Switch checked={countLikely} onChange={toggleLikely} label="Contar as entradas prováveis no número principal" />}
        </section>

        <section className="panel card box-card">
          {box ? (
            <>
              <div className="card-title" style={{ justifyContent: "space-between" }}>
                Caixinha {box.name} <span className="pill blue">Nossa reserva</span>
              </div>
              <div>
                <Amount cents={box.balance} size="md" />
                <div className="label">{goal > 0 ? `guardados de ${brl(goal)} · ${Math.round(progress)}%` : "guardados"}</div>
              </div>
              {goal > 0 && (
                <div className="progress">
                  <div style={{ width: `${progress}%` }} />
                </div>
              )}
              {perMonth > 0 && monthsLeft > 0 && (
                <p className="muted">
                  Guardando <b style={{ color: "var(--text)" }}>{brl(perMonth)} por mês</b>, a caixinha chega na meta em {monthShortLabel(plan.targetMonth - 1)}.{" "}
                  {avgSurplus >= perMonth ? "Cabe na sobra prevista do plano." : `É mais do que a sobra prevista, de cerca de ${brl(Math.max(0, avgSurplus))} por mês.`}
                </p>
              )}
              {goal > 0 && perMonth === 0 && <p className="muted">A caixinha já chegou na meta.</p>}
              <div className="box-actions">
                <button className="btn primary" onClick={() => setDeposit(perMonth)}>
                  <Icon name="plus" /> Guardar agora
                </button>
                <Link className="btn ghost" href="/reserva">
                  Abrir caixinha
                </Link>
              </div>
            </>
          ) : (
            <>
              <div className="card-title">Guardar para este plano</div>
              <p className="muted">Crie uma caixinha na reserva com o nome e a meta do plano e acompanhe aqui o que já foi guardado.</p>
              <div className="box-actions">
                <button className="btn primary" onClick={() => mutate("PATCH", `/api/plans/${plan.id}`, { createBox: true }, "Caixinha criada")}>
                  <Icon name="plus" /> Criar caixinha
                </button>
                <Link className="btn ghost" href={edit(2)}>
                  Usar uma que já existe
                </Link>
              </div>
            </>
          )}
        </section>
      </div>

      {changes && (
        <section className="note-box amber">
          <span style={{ flex: "1 1 320px" }}>
            <b>O que mudou desde a última vez</b>
            {changes.from !== changes.to
              ? `A projeção de ${MONTHS[plan.targetMonth % 12].toLowerCase()} foi de ${brl(changes.from)} para ${brl(changes.to)}.`
              : "O total não mudou, mas as faturas se moveram entre os meses."}{" "}
            {changes.cards
              .slice(0, 3)
              .map((c) => `A fatura de ${monthShortLabel(c.month)} ${c.delta > 0 ? "subiu" : "caiu"} ${brl(Math.abs(c.delta))}.`)
              .join(" ")}
          </span>
          <button className="btn" onClick={() => mutate("PATCH", `/api/plans/${plan.id}`, { snapshot: snap })}>
            Entendi
          </button>
        </section>
      )}

      <section className="panel card">
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "baseline", gap: "8px 20px", marginBottom: 14 }}>
          <div className="card-title">Quanto {plural ? "vocês terão" : "você terá"} a cada mês</div>
          <div className="plan-legend">
            <span>
              <i style={{ background: "color-mix(in srgb, var(--blue) 40%, var(--panel))" }} />
              Dinheiro certo
            </span>
            {hasLikely && (
              <span>
                <i style={{ border: "1.5px dashed color-mix(in srgb, var(--blue) 55%, var(--panel))" }} />
                Entrada provável
              </span>
            )}
            <span className="muted">Toque em um mês para ver o valor</span>
          </div>
        </div>
        <PlanChart
          cols={cols}
          selected={selected}
          onSelect={setSelected}
          goal={plan.cost ? { value: plan.cost, label: `${plan.name} · ${brl0(plan.cost)}` } : null}
        />
      </section>

      <div className="grid-2">
        <section className="panel card">
          <div className="card-title">Como chegamos nesse número</div>
          <div style={{ marginTop: 8 }}>
            {rows.map((r) => (
              <div className={`sum-row ${r.off ? "off" : ""}`} key={r.label}>
                <span className="t">{r.label}</span>
                <span className={`pill ${r.off ? "gray" : r.cls}`}>{r.off ? "Não contado" : r.tag}</span>
                <span className={`money ${r.value < 0 ? "neg" : "pos"}`} style={{ minWidth: 108, textAlign: "right" }}>
                  {r.value < 0 ? "− " : "+ "}
                  {brl(Math.abs(r.value))}
                </span>
              </div>
            ))}
            <div className="sum-row" style={{ borderBottom: 0, fontWeight: 700 }}>
              <span className="t" style={{ color: "var(--text)" }}>Em {monthLabel(plan.targetMonth)}</span>
              <span className="money">{brl(total)}</span>
            </div>
          </div>
        </section>

        <section className="panel card">
          <div className="card-title">Suas respostas</div>
          <p className="muted" style={{ marginTop: 4 }}>Mude qualquer uma e o plano recalcula.</p>
          <div style={{ marginTop: 6 }}>
            {answers.map((a) => (
              <div className="sum-row" key={a.q}>
                <span className="t">
                  <span className="label" style={{ display: "block" }}>{a.q}</span>
                  <b style={{ color: "var(--text)", fontWeight: 600 }}>{a.a}</b>
                </span>
                <Link className="btn ghost sm" href={edit(a.step)}>
                  Editar
                </Link>
              </div>
            ))}
          </div>
        </section>
      </div>

      {deposit != null && box && (
        <Modal
          title={`Guardar na caixinha ${box.name}`}
          onClose={() => setDeposit(null)}
          footer={
            <>
              <button className="btn" onClick={() => setDeposit(null)}>
                Cancelar
              </button>
              <button
                className="btn primary"
                disabled={deposit <= 0}
                onClick={async () => {
                  if (await mutate("POST", "/api/reserve", { amount: deposit, description: `Depósito · ${box.name}`, boxId: box.id }, "Guardado na caixinha")) setDeposit(null);
                }}
              >
                Guardar
              </button>
            </>
          }
        >
          <div className="modal-body">
            <Field label="Valor" hint="Guardar na caixinha não muda a projeção: o dinheiro só passa a ficar separado.">
              <MoneyInput value={deposit} onChange={setDeposit} autoFocus />
            </Field>
          </div>
        </Modal>
      )}
    </>
  );
}
