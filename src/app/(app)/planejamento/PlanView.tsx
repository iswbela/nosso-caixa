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
import type { Fx } from "@/lib/fx";
import { chosenOption, extraPerMonth, firstMonthCovering, hasDetails, monthlyToGoal, monthNet, monthTotal, PLAN_MAX_MONTHS, planChanges, planCost, projectPlan, snapshotOf, type BasisMonth } from "@/lib/plan";
import type { BoxLite, PlanLite } from "@/lib/plan-data";
import { brl0, PlanChart } from "./PlanChart";
import { CostBoard } from "./PlanCosts";

export function PlanView({ plan, basis, m0, box, members, fx }: { plan: PlanLite; basis: BasisMonth[]; m0: number; box: BoxLite | null; members: number; fx: Fx }) {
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
  /** custo pela cotação de hoje (ou o valor informado, quando o plano não tem orçamento detalhado) */
  const cost = planCost(plan, fx.rates);
  const details = hasDetails(plan.details) ? plan.details : null;
  const chosen = details ? chosenOption(details) : null;

  // Projeção além do mês-alvo: até onde o app tem dados (no máximo o limite de um plano).
  const from = Math.max(m0, plan.startMonth);
  const horizonEnd = Math.max(plan.targetMonth, Math.min(plan.startMonth + PLAN_MAX_MONTHS, basis.length ? basis[basis.length - 1].month : plan.targetMonth));
  const full = useMemo(() => projectPlan(basis, { ...plan, targetMonth: horizonEnd }), [basis, plan, horizonEnd]);
  const maxAhead = horizonEnd - plan.targetMonth;
  /** primeiro mês em que o dinheiro previsto cobre o custo */
  const fitMonth = cost != null && cost > 0 ? firstMonthCovering(full.months, cost, countLikely, from) : null;
  const [ahead, setAhead] = useState(() => {
    const need = fitMonth != null && fitMonth > plan.targetMonth ? fitMonth - plan.targetMonth : 0;
    return Math.min(maxAhead, [6, 12].find((n) => n >= need) ?? maxAhead);
  });
  const shown = full.months.filter((m) => m.month <= plan.targetMonth + ahead);
  const sel = full.months.find((m) => m.month === selected) ?? null;
  const selTotal = sel ? monthTotal(sel, countLikely) : 0;
  const canMove = selected !== plan.targetMonth && selected >= from && selected <= plan.startMonth + PLAN_MAX_MONTHS;
  /** os meses em que mais sobra dinheiro, para escolher quando fazer o plano */
  const best = full.months
    .filter((m) => m.month >= from)
    .map((m) => ({ month: m.month, net: monthNet(m) }))
    .filter((m) => m.net > 0)
    .sort((a, b) => b.net - a.net)
    .slice(0, 3);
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
  const goal = box ? box.goal || cost || 0 : 0;
  const perMonth = box ? monthlyToGoal(goal, box.balance, Math.max(m0, plan.startMonth), plan.targetMonth) : 0;
  const progress = goal > 0 && box ? Math.min(100, Math.max(0, (box.balance / goal) * 100)) : 0;
  const future = proj.months.filter((m) => m.month >= m0);
  const avgSurplus = future.length ? Math.round(future.reduce((s, m) => s + monthNet(m), 0) / future.length) : 0;
  const missing = cost != null ? cost - total : 0;
  const moreAMonth = extraPerMonth(missing, from, plan.targetMonth);

  async function moveTo(m: number) {
    if (await mutate("PATCH", `/api/plans/${plan.id}`, { targetMonth: m }, `Plano movido para ${monthLabel(m).toLowerCase()}`)) setSelected(m);
  }

  const cols = shown.map((m) => ({
    month: m.month,
    value: m.balance,
    likely: m.likely,
    sub: `${m.closed ? "fatura real" : "parcelas"} ${brl0(m.cards).replace("R$ ", "")}`,
    tag: [m.month === plan.targetMonth ? "mês do plano" : "", m.month === fitMonth && fitMonth !== plan.targetMonth ? "já cabe" : ""].filter(Boolean).join(" · ") || undefined,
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
    {
      q: "Quanto vai custar?",
      a:
        cost == null
          ? details?.options.length
            ? "Escolha uma das opções"
            : "Ainda não sei"
          : chosen
            ? `${brl(cost)} · ${chosen.destination}, ${chosen.weeks} ${chosen.weeks === 1 ? "semana" : "semanas"}${chosen.agency ? ` (${chosen.agency})` : ""}`
            : details
              ? `${brl(cost)} · orçamento em ${details.items.length} ${details.items.length === 1 ? "item" : "itens"}`
              : brl(cost),
      step: 1,
    },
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
            {cost != null && cost > 0 && (
              <div className={total >= cost ? "ok" : "short"}>
                <span className="label">Depois dos {brl(cost)} de {plan.name}</span>
                <b>{total >= cost ? `sobram ${brl(total - cost)}` : `faltam ${brl(cost - total)}`}</b>
              </div>
            )}
            {cost != null && cost > 0 && total < cost && (
              <div>
                <span className="label">{fitMonth != null ? "Cabe a partir de" : `Até ${monthShortLabel(horizonEnd)}`}</span>
                <b>{fitMonth != null ? monthLabel(fitMonth) : "ainda não cabe"}</b>
                {fitMonth != null && (
                  <button className="btn sm" style={{ marginTop: 8 }} onClick={() => moveTo(fitMonth)}>
                    Mudar o plano para esse mês
                  </button>
                )}
              </div>
            )}
            {cost != null && cost > 0 && total < cost && monthsLeft >= 0 && (
              <div>
                <span className="label">Para caber em {monthShortLabel(plan.targetMonth)}</span>
                <b>{brl(moreAMonth)} a mais por mês</b>
                <span className="label">guardando além do previsto, de {monthShortLabel(from)} até lá</span>
              </div>
            )}
            {cost != null && cost > 0 && total >= cost && fitMonth != null && fitMonth < plan.targetMonth && (
              <div>
                <span className="label">Dá para antecipar</span>
                <b>já cabe em {monthLabel(fitMonth).toLowerCase()}</b>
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
          goal={cost ? { value: cost, label: `${plan.name} · ${brl0(cost)}` } : null}
        />
        {maxAhead > 0 && (
          <div className="choices horizon" role="group" aria-label="Até onde projetar">
            <span className="label">Projetar</span>
            {[0, 6, 12, maxAhead]
              .filter((n, i, all) => n <= maxAhead && all.indexOf(n) === i)
              .map((n) => (
                <button key={n} type="button" className={`choice sm ${ahead === n ? "on" : ""}`} aria-pressed={ahead === n} onClick={() => (setAhead(n), selected > plan.targetMonth + n ? setSelected(plan.targetMonth) : null)}>
                  {n === 0 ? `Até ${monthShortLabel(plan.targetMonth)}` : n === maxAhead ? `Tudo, até ${monthShortLabel(horizonEnd)}` : `+ ${n} meses`}
                </button>
              ))}
          </div>
        )}
        {sel && (
          <div className="plan-month">
            <div className="head">
              <span>
                <b>{monthLabel(sel.month)}</b>
                <span className="label">
                  {sel.month === plan.targetMonth ? "Mês do plano" : sel.month - m0 > 0 ? `Daqui a ${sel.month - m0} ${sel.month - m0 === 1 ? "mês" : "meses"}` : sel.month === m0 ? "Este mês" : "Mês passado"}
                  {sel.month > plan.targetMonth ? " · sem descontar o custo do plano" : ""}
                </span>
              </span>
              {canMove && (
                <button className="btn sm" onClick={() => moveTo(sel.month)}>
                  Planejar para este mês
                </button>
              )}
            </div>
            <div className="plan-tiles">
              <div>
                <span className="label">Entra no mês</span>
                <b>{brl(sel.income + sel.extraCertain + sel.others + (countLikely ? sel.extraLikely : 0))}</b>
              </div>
              <div>
                <span className="label">Sai no mês</span>
                <b>{brl(sel.bills + sel.cards + sel.estimate + sel.oneOff)}</b>
              </div>
              <div>
                <span className="label">Sobra do mês</span>
                <b style={{ color: monthNet(sel) + (countLikely ? sel.extraLikely : 0) < 0 ? "var(--red)" : undefined }}>{brl(monthNet(sel) + (countLikely ? sel.extraLikely : 0))}</b>
              </div>
              <div className={cost ? (selTotal >= cost ? "ok" : "short") : ""}>
                <span className="label">Acumulado{cost ? ` · ${selTotal >= cost ? "cobre o plano" : "ainda não cobre"}` : ""}</span>
                <b>{cost ? (selTotal >= cost ? `sobram ${brl(selTotal - cost)}` : `faltam ${brl(cost - selTotal)}`) : brl(selTotal)}</b>
              </div>
            </div>
          </div>
        )}
        {best.length > 0 && (
          <p className="muted" style={{ marginTop: 12 }}>
            Meses em que mais sobra:{" "}
            {best.map((b, i) => (
              <span key={b.month}>
                {i > 0 ? ", " : ""}
                <b style={{ color: "var(--text)" }}>{monthShortLabel(b.month)}</b> (+{brl0(b.net)})
              </span>
            ))}
            . São os melhores para pagar uma parte grande do plano.
          </p>
        )}
      </section>

      {details && (
        <CostBoard
          details={details}
          fx={fx}
          months={full.months}
          countLikely={countLikely}
          selected={selected}
          from={from}
          cost={cost}
          editHref={edit(1)}
          onChoose={(id, c) => mutate("PATCH", `/api/plans/${plan.id}`, { details: { ...details, chosenId: id }, ...(c != null ? { cost: c } : {}) }, "Opção do plano trocada")}
        />
      )}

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
