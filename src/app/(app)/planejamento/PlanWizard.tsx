"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/AppProvider";
import { Icon } from "@/components/Icons";
import { Amount, MoneyInput } from "@/components/ui";
import { api } from "@/lib/client";
import { brl } from "@/lib/money";
import { monthLabel, monthShortLabel, MONTHS } from "@/lib/month";
import type { Fx } from "@/lib/fx";
import {
  detailCurrencies,
  detailsCost,
  EMPTY_DETAILS,
  hasDetails,
  PLAN_KINDS,
  PLAN_KIND_LABEL,
  PLAN_MAX_MONTHS,
  projectPlan,
  spendHints,
  type BasisMonth,
  type PlanDetails,
  type PlanExtra,
  type PlanKind,
  type PlanOneOff,
  type PlanScopeT,
} from "@/lib/plan";
import type { BoxLite, PlanLite } from "@/lib/plan-data";
import { brl0, PlanChart } from "./PlanChart";
import { EXCHANGE_PRESETS, FxLine, ItemsEditor, MarginField, OptionsEditor, TRIP_PRESETS } from "./PlanCosts";

const STEPS = ["Objetivo", "O que já sabemos", "Gastos médios", "Entradas extras"];
const EXTRA_PRESETS = ["Venda de um bem", "Venda de ações", "Serviço ou freela", "13º, férias ou bônus", "Restituição do IR"];
const ONEOFF_PRESETS = ["Natal e festas", "IPVA, IPTU, matrícula"];
const DEFAULT_NAME: Record<PlanKind, string> = { VIAGEM: "Viagem", INTERCAMBIO: "Intercâmbio", COMPRA: "Compra", DIVIDA: "Quitar dívida", LIVRE: "Meu plano" };
const uid = () => Math.random().toString(36).slice(2, 10);

function MonthSelect({ value, from, to, onChange, label }: { value: number; from: number; to: number; onChange: (m: number) => void; label?: string }) {
  const months = Array.from({ length: Math.max(1, to - from + 1) }, (_, k) => from + k);
  return (
    <select className="input" value={value} aria-label={label} onChange={(e) => onChange(Number(e.target.value))}>
      {!months.includes(value) && <option value={value}>{monthLabel(value)}</option>}
      {months.map((m) => (
        <option key={m} value={m}>
          {monthLabel(m)}
        </option>
      ))}
    </select>
  );
}

/** Lista editável de entradas extras ou de gastos pontuais. */
function Rows<T extends PlanOneOff & { certain?: boolean }>({
  rows,
  onChange,
  from,
  to,
  withCertainty,
}: {
  rows: T[];
  onChange: (rows: T[]) => void;
  from: number;
  to: number;
  withCertainty?: boolean;
}) {
  const set = (id: string, patch: Partial<T>) => onChange(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  return (
    <>
      {rows.map((r) => (
        <div className="plan-item" key={r.id}>
          <div className="cols">
            <label className="field">
              <span>O que é</span>
              <input className="input" value={r.label} maxLength={60} onChange={(e) => set(r.id, { label: e.target.value } as Partial<T>)} />
            </label>
            <label className="field">
              <span>{withCertainty ? "Quanto deve render" : "Quanto"}</span>
              <MoneyInput value={r.amount} onChange={(v) => set(r.id, { amount: v } as Partial<T>)} />
            </label>
            <label className="field">
              <span>{withCertainty ? "Quando entra" : "Em que mês"}</span>
              <MonthSelect value={r.month} from={from} to={to} onChange={(m) => set(r.id, { month: m } as Partial<T>)} />
            </label>
          </div>
          <div className="foot">
            {withCertainty ? (
              <div className="choices" role="group" aria-label="O quanto é certo">
                <button type="button" className={`choice ${r.certain ? "on" : ""}`} aria-pressed={!!r.certain} onClick={() => set(r.id, { certain: true } as Partial<T>)}>
                  Já é certo
                </button>
                <button type="button" className={`choice ${r.certain ? "" : "on"}`} aria-pressed={!r.certain} onClick={() => set(r.id, { certain: false } as Partial<T>)}>
                  Provável
                </button>
              </div>
            ) : (
              <span />
            )}
            <button type="button" className="btn ghost danger" onClick={() => onChange(rows.filter((x) => x.id !== r.id))}>
              <Icon name="trash" /> Remover
            </button>
          </div>
        </div>
      ))}
    </>
  );
}

export function PlanWizard({
  m0,
  basis,
  dailyBudget,
  members,
  boxes,
  fx,
  initial,
  prefillBox,
  initialStep,
}: {
  m0: number;
  basis: Record<PlanScopeT, BasisMonth[]>;
  dailyBudget: Record<PlanScopeT, number>;
  members: number;
  boxes: BoxLite[];
  /** cotação do dia das moedas estrangeiras */
  fx: Fx;
  /** plano em edição */
  initial: PlanLite | null;
  /** caixinha de onde o wizard foi aberto */
  prefillBox: BoxLite | null;
  initialStep: number;
}) {
  const router = useRouter();
  const { toast } = useApp();
  const startMonth = initial?.startMonth ?? m0;
  const lastMonth = startMonth + PLAN_MAX_MONTHS;
  const clampTarget = (m: number) => Math.min(lastMonth, Math.max(m0, m));

  const [step, setStep] = useState(Math.min(4, Math.max(1, initialStep)));
  const [kind, setKind] = useState<PlanKind>((PLAN_KINDS as readonly string[]).includes(initial?.kind ?? "") ? (initial!.kind as PlanKind) : "VIAGEM");
  const [name, setName] = useState(initial?.name ?? prefillBox?.name ?? "");
  const [scope, setScope] = useState<PlanScopeT>(initial?.scope ?? (members > 1 ? "GROUP" : "ME"));
  const [target, setTarget] = useState(clampTarget(initial?.targetMonth ?? prefillBox?.targetMonth ?? m0 + 6));
  /** como o custo é informado: um valor, um orçamento item por item (viagem) ou ainda não sei */
  const [costMode, setCostMode] = useState<"known" | "items" | "unknown">(
    initial ? (initial.kind === "VIAGEM" && hasDetails(initial.details) ? "items" : initial.cost != null ? "known" : "unknown") : !prefillBox || prefillBox.goal > 0 ? "known" : "unknown",
  );
  const [details, setDetails] = useState<PlanDetails>(initial?.details ?? EMPTY_DETAILS);
  const [cost, setCost] = useState(initial?.cost ?? prefillBox?.goal ?? 0);
  const [saved, setSaved] = useState(initial?.saved ?? prefillBox?.balance ?? 0);
  /** "" = sem caixinha, "new" = criar uma, ou o id de uma caixinha existente */
  const [boxChoice, setBoxChoice] = useState<string>(initial?.boxId ?? prefillBox?.id ?? "");
  const [spend, setSpend] = useState<number | null>(initial ? initial.monthlySpend : null);
  const [extras, setExtras] = useState<PlanExtra[]>(initial?.extras ?? []);
  const [oneOffs, setOneOffs] = useState<PlanOneOff[]>(initial?.oneOffs ?? []);
  const [saving, setSaving] = useState(false);

  const rows = basis[scope];
  const hints = useMemo(() => spendHints(rows, m0), [rows, m0]);
  const budget = dailyBudget[scope];
  // Enquanto a pessoa não escolhe, vale a média real (ou o orçamento do dia a dia, se não houver histórico).
  const monthlySpend = spend ?? (hints.average || budget);
  // Num plano novo, o dia a dia só entra na conta depois de perguntado (passo 3).
  const spendAsked = !!initial || step >= 3;
  const you = scope === "GROUP" && members > 1 ? "vocês" : "você";
  const owns = scope === "GROUP" && members > 1 ? "vocês terão" : "você terá";

  // Orçamento detalhado: opções de intercâmbio (com os outros custos) ou os itens de uma viagem.
  const exchange = kind === "INTERCAMBIO";
  const itemized = exchange || (kind === "VIAGEM" && costMode === "items");
  const costKnown = costMode === "known";
  const cleanDetails = useMemo<PlanDetails | null>(() => {
    if (!itemized) return null;
    const options = exchange ? details.options.filter((o) => o.destination.trim() && o.price > 0 && o.weeks >= 1).map((o) => ({ ...o, destination: o.destination.trim(), agency: o.agency.trim() })) : [];
    const items = details.items.filter((i) => i.label.trim() && i.amount > 0).map((i) => ({ ...i, label: i.label.trim() }));
    const d = { days: exchange ? 0 : details.days, items, options, chosenId: options.find((o) => o.id === details.chosenId)?.id ?? options[0]?.id ?? null, marginBps: details.marginBps };
    return hasDetails(d) ? d : null;
  }, [itemized, exchange, details]);
  const budgetCost = detailsCost(cleanDetails, fx.rates);
  const planCost = itemized ? budgetCost : kind !== "LIVRE" && costKnown && cost > 0 ? cost : null;
  const chosen = details.options.find((o) => o.id === details.chosenId) ?? null;

  const proj = useMemo(
    () => projectPlan(rows, { startMonth, targetMonth: target, cost: planCost, saved, monthlySpend: spendAsked ? monthlySpend : 0, extras, oneOffs }),
    [rows, startMonth, target, planCost, saved, spendAsked, monthlySpend, extras, oneOffs],
  );
  const monthsLeft = Math.max(0, target - m0);
  // caixinhas livres: as que não têm plano, mais a que já é deste plano
  const freeBoxes = boxes.filter((b) => b.planId == null || (initial && b.id === initial.boxId));
  const linkedBox = boxes.find((b) => b.id === boxChoice);
  const title = name.trim() || DEFAULT_NAME[kind];

  function pickBox(v: string) {
    setBoxChoice(v);
    const b = boxes.find((x) => x.id === v);
    // o saldo da caixinha vira o "já separado" (num plano em edição, o valor registrado no início é mantido)
    if (b && !(initial && initial.boxId === b.id)) setSaved(Math.max(0, b.balance));
  }

  function addRow<T extends PlanOneOff>(list: T[], set: (v: T[]) => void, label: string, extra: object) {
    set([...list, { id: uid(), label, amount: 0, month: Math.min(target, Math.max(m0, startMonth) + 1), ...extra } as T]);
  }

  async function save() {
    if (!name.trim()) {
      setStep(1);
      toast("Dê um nome ao plano");
      return;
    }
    const clean = <T extends PlanOneOff>(xs: T[]) => xs.filter((x) => x.amount > 0 && x.label.trim()).map((x) => ({ ...x, label: x.label.trim() }));
    const data = {
      kind,
      name: name.trim(),
      scope,
      targetMonth: target,
      cost: planCost,
      details: cleanDetails,
      saved,
      monthlySpend,
      extras: clean(extras),
      oneOffs: clean(oneOffs),
      createBox: boxChoice === "new",
      ...(boxChoice && boxChoice !== "new" ? { boxId: boxChoice } : initial && boxChoice === "" ? { boxId: null } : {}),
    };
    setSaving(true);
    try {
      const id = initial
        ? (await api("PATCH", `/api/plans/${initial.id}`, data), initial.id)
        : (await api<{ id: string }>("POST", "/api/plans", data)).id;
      router.push(`/planejamento/${id}`);
      router.refresh();
    } catch (e) {
      toast((e as Error).message);
      setSaving(false);
    }
  }

  const sum = [
    { label: "Já separado", value: proj.saved },
    { label: `Salários · ${proj.months.length} ${proj.months.length === 1 ? "mês" : "meses"}`, value: proj.totals.income },
    { label: "Entradas certas", value: proj.totals.extraCertain },
    { label: "Faturas dos cartões", value: -proj.totals.cards },
    { label: "A receber de outras pessoas", value: proj.totals.others },
    { label: "Contas da casa e pessoais", value: -proj.totals.bills },
    { label: "Compras novas (estimativa)", value: -proj.totals.estimate },
    { label: "Gastos pontuais", value: -proj.totals.oneOffs },
  ].filter((r) => r.value !== 0);

  return (
    <>
      <section className="panel wiz-head">
        <div>
          <p>{initial ? "Rever respostas" : "Novo planejamento"}{step > 1 ? ` · ${title} · ${monthLabel(target)}` : ""}</p>
          <h1>
            {step === 1 && "Vamos entender o que você quer fazer"}
            {step === 2 && "Confira o que o Nosso Caixa já sabe"}
            {step === 3 && "Agora, o dia a dia até lá"}
            {step === 4 && "Por último, dinheiro que pode entrar"}
          </h1>
        </div>
        <ol className="wiz-steps">
          {STEPS.map((s, i) => (
            <li key={s}>
              <button type="button" className={step === i + 1 ? "on" : step > i + 1 ? "done" : ""} aria-current={step === i + 1 ? "step" : undefined} onClick={() => setStep(i + 1)}>
                <i>{i + 1}</i>
                {s}
              </button>
            </li>
          ))}
        </ol>
      </section>

      <div className="wiz-grid">
        <section className="panel wiz-main">
          {step === 1 && (
            <>
              <fieldset className="wiz-q lead">
                <legend>O que você está planejando?</legend>
                <div className="choices">
                  {PLAN_KINDS.map((k) => (
                    <button key={k} type="button" className={`choice ${kind === k ? "on" : ""}`} aria-pressed={kind === k} onClick={() => setKind(k)}>
                      {PLAN_KIND_LABEL[k]}
                    </button>
                  ))}
                </div>
              </fieldset>

              <div className="field-row">
                <label className="field">
                  <span>Como vamos chamar esse plano?</span>
                  <input className="input" value={name} maxLength={60} placeholder={kind === "VIAGEM" ? `Viagem de ${MONTHS[target % 12].toLowerCase()}` : kind === "INTERCAMBIO" ? "Intercâmbio em Londres" : DEFAULT_NAME[kind]} onChange={(e) => setName(e.target.value)} />
                </label>
                <label className="field">
                  <span>Quando você precisa do dinheiro?</span>
                  <MonthSelect value={target} from={m0} to={lastMonth} onChange={setTarget} />
                  <small>{monthsLeft === 0 ? "É este mês." : `${monthsLeft === 1 ? "Falta 1 mês" : `Faltam ${monthsLeft} meses`}. Vou olhar todas as faturas até lá.`}</small>
                </label>
              </div>

              {exchange && (
                <>
                  <fieldset className="wiz-q">
                    <legend>Quais opções você está cotando?</legend>
                    <p>
                      Salve cada combinação de destino, agência e duração com o preço na moeda em que foi cotado. No plano, eu comparo todas e mostro em que mês cada uma cabe. O valor em reais
                      acompanha a cotação do dia.
                    </p>
                    <OptionsEditor details={details} onChange={setDetails} fx={fx} />
                  </fieldset>
                  <fieldset className="wiz-q">
                    <legend>O que mais entra na conta?</legend>
                    <p>Custos fora do pacote da agência. Os cobrados por semana seguem a duração de cada opção.</p>
                    <ItemsEditor items={details.items} onChange={(items) => setDetails({ ...details, items })} days={(chosen?.weeks ?? 0) * 7} presets={EXCHANGE_PRESETS} fx={fx} marginBps={details.marginBps} />
                  </fieldset>
                </>
              )}

              {kind !== "LIVRE" && !exchange && (
                <fieldset className="wiz-q">
                  <legend>Você já sabe quanto isso vai custar?</legend>
                  <div className="opt-grid">
                    <label className={`slot-opt ${costKnown ? "on" : ""}`}>
                      <input type="radio" name="custo" checked={costKnown} onChange={() => setCostMode("known")} />
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <b>Sim, tenho uma ideia</b>
                        <span style={{ display: "block", marginTop: 8 }}>
                          <MoneyInput value={cost} onChange={(v) => (setCost(v), setCostMode("known"))} />
                        </span>
                      </span>
                    </label>
                    {kind === "VIAGEM" && (
                      <label className={`slot-opt ${itemized ? "on" : ""}`}>
                        <input type="radio" name="custo" checked={itemized} onChange={() => setCostMode("items")} />
                        <span>
                          <b>Quero montar o orçamento</b>
                          <small>Hotel, comida, transporte, passeios: some item por item, em real ou na moeda do destino.</small>
                        </span>
                      </label>
                    )}
                    <label className={`slot-opt ${!costKnown && !itemized ? "on" : ""}`}>
                      <input type="radio" name="custo" checked={!costKnown && !itemized} onChange={() => setCostMode("unknown")} />
                      <span>
                        <b>Ainda não sei</b>
                        <small>Sem problema: eu mostro quanto {owns} em {MONTHS[target % 12].toLowerCase()} e você decide o tamanho.</small>
                      </span>
                    </label>
                  </div>
                </fieldset>
              )}

              {itemized && !exchange && (
                <fieldset className="wiz-q">
                  <legend>O orçamento da viagem</legend>
                  <label className="field" style={{ maxWidth: 260 }}>
                    <span>Quantos dias de viagem?</span>
                    <input
                      className="input"
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={1100}
                      value={details.days || ""}
                      placeholder="7"
                      onChange={(e) => setDetails({ ...details, days: Math.min(1100, Math.max(0, Math.round(Number(e.target.value)) || 0)) })}
                    />
                    <small>Usado nos itens cobrados por dia ou por semana.</small>
                  </label>
                  <ItemsEditor items={details.items} onChange={(items) => setDetails({ ...details, items })} days={details.days} presets={TRIP_PRESETS} fx={fx} marginBps={details.marginBps} />
                </fieldset>
              )}

              {itemized && detailCurrencies(details).length > 0 && (
                <fieldset className="wiz-q">
                  <legend>Câmbio</legend>
                  <FxLine fx={fx} currencies={detailCurrencies(details)} />
                  <MarginField value={details.marginBps} onChange={(marginBps) => setDetails({ ...details, marginBps })} />
                </fieldset>
              )}

              {itemized && (
                <div className="sum-row" style={{ borderBottom: 0, fontWeight: 700 }}>
                  <span className="t" style={{ color: "var(--text)" }}>
                    {exchange && chosen?.destination ? `Custo de ${chosen.destination.trim()}, ${chosen.weeks} ${chosen.weeks === 1 ? "semana" : "semanas"}` : "Custo total"} pela cotação de hoje
                  </span>
                  <span className="money">{budgetCost != null ? brl(budgetCost) : cleanDetails ? "Sem cotação agora" : "Preencha acima"}</span>
                </div>
              )}

              {members > 1 && (
                <fieldset className="wiz-q">
                  <legend>De quem é o dinheiro que entra nessa conta?</legend>
                  <div className="choices">
                    <button type="button" className={`choice ${scope === "GROUP" ? "on" : ""}`} aria-pressed={scope === "GROUP"} onClick={() => setScope("GROUP")}>
                      {members === 2 ? "De nós dois" : "De todo o grupo"}
                    </button>
                    <button type="button" className={`choice ${scope === "ME" ? "on" : ""}`} aria-pressed={scope === "ME"} onClick={() => setScope("ME")}>
                      Só o meu
                    </button>
                  </div>
                  {scope === "ME" && <p>Só você vê este plano. As contas da casa entram pela sua parte.</p>}
                </fieldset>
              )}
            </>
          )}

          {step === 2 && (
            <>
              <div className="wiz-q lead">
                <h2>{scope === "ME" ? "Sua parte das faturas" : "As faturas"} até {MONTHS[target % 12].toLowerCase()}</h2>
                <p>São os valores reais já lançados nos cartões: a fatura do mês e as parcelas dos meses seguintes. Sempre que uma fatura mudar, o plano muda junto.</p>
                <PlanChart cols={proj.months.map((m) => ({ month: m.month, value: m.cards, sub: brl0(m.cards), note: m.closed ? "fechada" : undefined }))} />
                <div className="sum-row" style={{ borderBottom: 0 }}>
                  <span className="t">
                    Total em faturas até {monthShortLabel(target)}: <b className="money">{brl(proj.totals.cards)}</b>
                    {proj.totals.others > 0 && (
                      <span className="label" style={{ display: "block", marginTop: 2 }}>
                        Desse total, <b className="money">{brl(proj.totals.others)}</b> são de outras pessoas e entram no plano como dinheiro a receber.
                      </span>
                    )}
                  </span>
                  <Link href="/cartoes" className="btn sm">
                    Falta alguma compra parcelada?
                  </Link>
                </div>
              </div>

              <div className="grid-2">
                <div className="plan-item">
                  <span className="label">Salários somados · {proj.months.length} {proj.months.length === 1 ? "mês" : "meses"}</span>
                  <b className="stat-v" style={{ fontSize: 19, letterSpacing: "-0.02em" }}>{brl(proj.totals.income)}</b>
                  <span className="label">De Nossa renda. O 13º já entra, quando está marcado na renda.</span>
                </div>
                <div className="plan-item">
                  <span className="label">Contas da casa e pessoais · {proj.months.length} {proj.months.length === 1 ? "mês" : "meses"}</span>
                  <b style={{ fontSize: 19, letterSpacing: "-0.02em" }}>{brl(proj.totals.bills)}</b>
                  <span className="label">{scope === "ME" ? "Sua parte das contas da casa, mais as suas contas." : "Todas as contas cadastradas."}</span>
                </div>
              </div>

              <fieldset className="wiz-q">
                <legend>Você já tem algum dinheiro separado para isso?</legend>
                <div className="field-row">
                  <label className="field">
                    <span>Quanto</span>
                    <MoneyInput value={saved} onChange={setSaved} />
                  </label>
                  <label className="field">
                    <span>Onde está guardado</span>
                    <select className="input" value={boxChoice} onChange={(e) => pickBox(e.target.value)}>
                      <option value="">Fora do Nosso Caixa</option>
                      {freeBoxes.map((b) => (
                        <option key={b.id} value={b.id}>
                          Caixinha {b.name} · {brl(b.balance)}
                        </option>
                      ))}
                      {!initial?.boxId && <option value="new">Criar uma caixinha para este plano</option>}
                    </select>
                  </label>
                </div>
                <p>
                  {linkedBox
                    ? `O plano fica ligado à caixinha ${linkedBox.name}: dá para acompanhar e guardar por lá.`
                    : boxChoice === "new"
                      ? "Vou criar uma caixinha na reserva com o nome e a meta deste plano."
                      : "Se quiser, ligue o plano a uma caixinha da reserva para acompanhar o que já foi guardado."}
                </p>
              </fieldset>
            </>
          )}

          {step === 3 && (
            <>
              <fieldset className="wiz-q lead">
                <legend>Quanto {you} {you === "vocês" ? "devem" : "deve"} gastar por mês com compras novas?</legend>
                <p>Mercado, lazer, transporte: tudo que ainda vai ser comprado. As parcelas que já estão nas faturas não entram aqui, para não contar duas vezes.</p>
                <div className="opt-grid">
                  {[
                    { key: "avg", title: "Manter o ritmo", value: hints.average, hint: "Média real dos últimos 3 meses" },
                    { key: "budget", title: "Orçamento do dia a dia", value: budget, hint: "O orçamento mensal já definido no app" },
                    { key: "low", title: "Apertar de verdade", value: hints.lowest < hints.average ? hints.lowest : 0, hint: "O mês mais barato dos últimos 6" },
                  ]
                    .filter((o, i, all) => o.value > 0 && all.findIndex((x) => x.value === o.value) === i)
                    .map((o) => (
                      <label key={o.key} className={`slot-opt ${monthlySpend === o.value ? "on" : ""}`}>
                        <input type="radio" name="gasto" checked={monthlySpend === o.value} onChange={() => setSpend(o.value)} />
                        <span>
                          <b>{o.title}</b>
                          <b className="big">{brl(o.value)}</b>
                          <small>{o.hint}</small>
                        </span>
                      </label>
                    ))}
                </div>
                <label className="field" style={{ maxWidth: 260 }}>
                  <span>Ou informe o valor por mês</span>
                  <MoneyInput value={monthlySpend} onChange={setSpend} />
                </label>
                {hints.average === 0 && <p>Ainda não há meses fechados com compras para calcular a sua média.</p>}
              </fieldset>

              <fieldset className="wiz-q">
                <legend>Algum mês vai fugir dessa média?</legend>
                <Rows rows={oneOffs} onChange={setOneOffs} from={Math.max(m0, startMonth)} to={target} />
                <div className="choices">
                  {ONEOFF_PRESETS.map((p) => (
                    <button key={p} type="button" className="choice add" onClick={() => addRow(oneOffs, setOneOffs, p, {})}>
                      + {p}
                    </button>
                  ))}
                  <button type="button" className="choice add" onClick={() => addRow(oneOffs, setOneOffs, "", {})}>
                    + Outro gasto pontual
                  </button>
                </div>
              </fieldset>
            </>
          )}

          {step === 4 && (
            <>
              <fieldset className="wiz-q lead">
                <legend>Vai entrar algum dinheiro fora do salário até {MONTHS[target % 12].toLowerCase()}?</legend>
                <p>Uma venda, um serviço que você vai prestar, um resgate. Diga também o quanto isso é certo: o plano mostra as duas contas.</p>
                <Rows rows={extras} onChange={setExtras} from={Math.max(m0, startMonth)} to={target} withCertainty />
                <div className="choices">
                  {EXTRA_PRESETS.map((p) => (
                    <button key={p} type="button" className="choice add" onClick={() => addRow(extras, setExtras, p, { certain: false })}>
                      + {p}
                    </button>
                  ))}
                  <button type="button" className="choice add" onClick={() => addRow(extras, setExtras, "", { certain: false })}>
                    + Outra entrada
                  </button>
                </div>
              </fieldset>
            </>
          )}
        </section>

        <aside className="wiz-side">
          <section className="panel card">
            <div className="card-title">Conta até aqui</div>
            <div style={{ marginTop: 8 }}>
              {sum.map((r) => (
                <div className="sum-row" key={r.label}>
                  <span className="t">{r.label}</span>
                  <span className={`money ${r.value < 0 ? "neg" : "pos"}`}>
                    {r.value < 0 ? "− " : "+ "}
                    {brl(Math.abs(r.value))}
                  </span>
                </div>
              ))}
            </div>
            <div className="label" style={{ marginTop: 14 }}>
              Em {monthLabel(target)} {owns}
            </div>
            <div style={{ marginTop: 4, color: proj.certain < 0 ? "var(--red)" : undefined }}>
              <Amount cents={proj.certain} size="lg" />
            </div>
            {!spendAsked && <div className="label" style={{ marginTop: 6 }}>Ainda sem descontar o dia a dia: é a pergunta do passo 3.</div>}
            {proj.totals.extraLikely > 0 && (
              <div className="label" style={{ marginTop: 6 }}>
                Se as entradas prováveis vierem: <b style={{ color: "var(--text)" }}>{brl(proj.withLikely)}</b>
              </div>
            )}
            {proj.cost != null && proj.cost > 0 && (
              <div className={`check-line ${proj.certain < proj.cost ? "over" : ""}`}>
                <Icon name={proj.certain < proj.cost ? "x" : "check"} />
                {proj.certain >= proj.cost ? (
                  <span>
                    Cobre os {brl(proj.cost)}, com <b>{brl(proj.certain - proj.cost)}</b> de folga
                  </span>
                ) : (
                  <span>
                    Faltam <b>{brl(proj.cost - proj.certain)}</b> para os {brl(proj.cost)}
                  </span>
                )}
              </div>
            )}
          </section>
          {step <= 2 ? (
            <section className="note-box">
              <span>
                <b>O que só você sabe</b>
                Quanto pretende gastar no dia a dia e se vai entrar algum dinheiro extra, como a venda de um carro. É isso que eu pergunto nos próximos passos.
              </span>
            </section>
          ) : (
            <section className="note-box amber">
              <span>
                <b>Como isso se ajusta sozinho</b>
                A estimativa vale só enquanto a fatura do mês está aberta. Quando ela fecha, o valor real substitui a estimativa daquele mês.
              </span>
            </section>
          )}
        </aside>
      </div>

      <div className="wiz-foot">
        {step > 1 ? (
          <button type="button" className="btn" onClick={() => setStep(step - 1)}>
            Voltar
          </button>
        ) : (
          <Link className="btn ghost" href={initial ? `/planejamento/${initial.id}` : "/planejamento"}>
            Cancelar
          </Link>
        )}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {initial && step < 4 && (
            <button type="button" className="btn" onClick={save} disabled={saving}>
              Salvar e ver o plano
            </button>
          )}
          {step < 4 ? (
            <button type="button" className="btn primary" onClick={() => (step === 1 && !name.trim() ? setName(title) : null, setStep(step + 1))}>
              Continuar <Icon name="right" />
            </button>
          ) : (
            <button type="button" className="btn primary" onClick={save} disabled={saving}>
              {saving ? "Salvando..." : "Ver meu plano"} <Icon name="right" />
            </button>
          )}
        </div>
      </div>
    </>
  );
}
