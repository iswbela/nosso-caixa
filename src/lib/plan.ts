// Planejamento: quanto vai sobrar até um mês-alvo. Regras puras (sem banco), valores em centavos.
import { balance, installmentFor, memberPart, ownCost, shareFractions, type CardIn, type GroupData } from "./finance.ts";
import { currentMonth, dateInMonth } from "./month.ts";

/** Até quantos meses à frente um plano pode mirar. */
export const PLAN_MAX_MONTHS = 36;

export const PLAN_KINDS = ["VIAGEM", "COMPRA", "DIVIDA", "LIVRE"] as const;
export type PlanKind = (typeof PLAN_KINDS)[number];
export const PLAN_KIND_LABEL: Record<PlanKind, string> = {
  VIAGEM: "Viagem",
  COMPRA: "Compra grande",
  DIVIDA: "Quitar uma dívida",
  LIVRE: "Só quero ver até onde chego",
};

export type PlanScopeT = "ME" | "GROUP";

/** Dinheiro que entra fora do salário (venda, serviço, resgate). */
export interface PlanExtra {
  id: string;
  label: string;
  amount: number;
  month: number;
  /** false = provável: aparece separado do dinheiro certo */
  certain: boolean;
}
/** Gasto pontual que foge da média (Natal, IPVA). */
export interface PlanOneOff {
  id: string;
  label: string;
  amount: number;
  month: number;
}
export interface PlanAnswers {
  startMonth: number;
  targetMonth: number;
  cost: number | null;
  saved: number;
  monthlySpend: number;
  extras: PlanExtra[];
  oneOffs: PlanOneOff[];
}

/** O que o app já sabe de um mês, para as pessoas do plano. */
export interface BasisMonth {
  month: number;
  /** salários (com 13º, quando marcado na renda) */
  income: number;
  /** contas da casa e pessoais */
  bills: number;
  /** parte dessas pessoas nas faturas dos cartões (valor real lançado, como vem na fatura) */
  cards: number;
  /**
   * parte de pessoas de fora do grupo nas compras desses cartões: elas devolvem, então entra
   * como dinheiro a receber (inclui os lançamentos fora da fatura, que só registram a dívida)
   */
  others: number;
  /** compras novas do mês (à vista ou 1ª parcela), sem assinaturas e já sem a parte de quem é de fora */
  fresh: number;
  /** as faturas do mês já fecharam: não entra mais estimativa, só o valor real */
  closed: boolean;
}

/**
 * Parte de `userId` nas faturas do mês `m`, quanto disso pessoas de fora devolvem e quanto é compra nova.
 * `total - others` é o mesmo custo de cartão do saldo previsto.
 */
export function cardParts(g: GroupData, userId: string, m: number): { total: number; others: number; fresh: number } {
  const fr = shareFractions(g, m).get(userId) ?? 0;
  let total = 0;
  let others = 0;
  let fresh = 0;
  for (const p of g.purchases) {
    const inst = installmentFor(p, m);
    if (!inst) continue;
    const card = g.cards.find((c) => c.id === p.cardId);
    if (!card) continue;
    let part = 0;
    let back = 0;
    if (p.shared) part = p.offInvoice ? 0 : Math.round(inst.amount * fr);
    else if (card.ownerId === userId) {
      // a parte de quem é do grupo sai da conta de quem pagou e entra na dela; a de quem é de fora volta como "a receber"
      part = (p.offInvoice ? 0 : inst.amount) - memberPart(p, inst.amount);
      back = part - ownCost(p, inst.amount);
    } else part = memberPart(p, inst.amount, userId);
    total += part;
    others += back;
    if (!p.recurring && inst.index === 1) fresh += part - back;
  }
  return { total, others, fresh };
}

/** A fatura do mês `m` deste cartão já fechou em `today`? */
export function invoiceClosed(card: Pick<CardIn, "closingDay" | "dueDay">, m: number, today: Date): boolean {
  const closingMonth = card.closingDay < card.dueDay ? m : m - 1;
  return today >= dateInMonth(closingMonth, card.closingDay);
}

export function basisMonth(g: GroupData, userIds: string[], m: number, today = new Date()): BasisMonth {
  let income = 0;
  let commitments = 0;
  let cards = 0;
  let others = 0;
  let fresh = 0;
  for (const id of userIds) {
    const b = balance(g, id, m);
    const parts = cardParts(g, id, m);
    income += b.salary;
    commitments += b.casa + b.pessoais;
    cards += parts.total;
    others += parts.others;
    fresh += parts.fresh;
  }
  const mine = g.cards.filter((c) => !c.archived && userIds.includes(c.ownerId));
  const closed = mine.length > 0 ? mine.every((c) => invoiceClosed(c, m, today)) : m < currentMonth(today);
  // o saldo previsto já desconta a parte de quem é de fora; aqui ela aparece separada, como a receber
  return { month: m, income, bills: commitments - (cards - others), cards, others, fresh, closed };
}

export interface PlanMonth extends BasisMonth {
  /** estimativa de compras novas que ainda falta acontecer neste mês */
  estimate: number;
  oneOff: number;
  extraCertain: number;
  extraLikely: number;
  /** saldo acumulado só com o que é certo */
  balance: number;
  /** entradas prováveis acumuladas até este mês */
  likely: number;
}

/**
 * Projeta o plano mês a mês. A estimativa de gastos cobre só compras novas: enquanto a fatura
 * do mês está aberta vale o maior entre a estimativa e o que já foi comprado; depois que fecha,
 * vale só o valor real da fatura.
 */
export function projectPlan(basis: BasisMonth[], a: PlanAnswers) {
  const by = new Map(basis.map((b) => [b.month, b]));
  const months: PlanMonth[] = [];
  const totals = { income: 0, bills: 0, cards: 0, others: 0, estimate: 0, oneOffs: 0, extraCertain: 0, extraLikely: 0 };
  let bal = a.saved;
  let likely = 0;
  for (let m = a.startMonth; m <= a.targetMonth; m++) {
    const b = by.get(m) ?? { month: m, income: 0, bills: 0, cards: 0, others: 0, fresh: 0, closed: false };
    const estimate = b.closed ? 0 : Math.max(0, a.monthlySpend - b.fresh);
    const sum = (xs: { amount: number; month: number }[]) => xs.reduce((s, x) => (x.month === m ? s + x.amount : s), 0);
    const oneOff = sum(a.oneOffs);
    const extraCertain = sum(a.extras.filter((e) => e.certain));
    const extraLikely = sum(a.extras.filter((e) => !e.certain));
    bal += b.income + extraCertain + b.others - b.bills - b.cards - estimate - oneOff;
    likely += extraLikely;
    totals.income += b.income;
    totals.bills += b.bills;
    totals.cards += b.cards;
    totals.others += b.others;
    totals.estimate += estimate;
    totals.oneOffs += oneOff;
    totals.extraCertain += extraCertain;
    totals.extraLikely += extraLikely;
    months.push({ ...b, estimate, oneOff, extraCertain, extraLikely, balance: bal, likely });
  }
  return {
    months,
    totals,
    saved: a.saved,
    cost: a.cost,
    /** quanto haverá no mês-alvo só com o que é certo */
    certain: bal,
    /** idem, contando as entradas prováveis */
    withLikely: bal + likely,
  };
}
export type PlanProjection = ReturnType<typeof projectPlan>;

/** Sugestões de gasto mensal a partir das compras novas dos meses já fechados antes de `m0`. */
export function spendHints(basis: BasisMonth[], m0: number): { average: number; lowest: number } {
  const past = basis
    .filter((b) => b.month < m0 && b.month >= m0 - 6)
    .sort((a, b) => b.month - a.month)
    .map((b) => b.fresh);
  const last3 = past.slice(0, 3).filter((v) => v > 0);
  const nonZero = past.filter((v) => v > 0);
  return {
    average: last3.length ? Math.round(last3.reduce((s, v) => s + v, 0) / last3.length) : 0,
    lowest: nonZero.length ? Math.min(...nonZero) : 0,
  };
}

/** Quanto guardar por mês para a caixinha chegar na meta até o mês anterior ao alvo. */
export function monthlyToGoal(goal: number, saved: number, fromMonth: number, targetMonth: number): number {
  const missing = goal - saved;
  if (missing <= 0) return 0;
  return Math.ceil(missing / Math.max(1, targetMonth - fromMonth));
}

export interface PlanSnapshot {
  total: number;
  cards: Record<string, number>;
}

/** Guarda o custo líquido de cada fatura (sem a parte de quem é de fora), como sempre foi guardado. */
export function snapshotOf(p: PlanProjection): PlanSnapshot {
  return { total: p.withLikely, cards: Object.fromEntries(p.months.map((m) => [String(m.month), m.cards - m.others])) };
}

/** O que mudou na projeção desde a última vez que o plano foi visto. */
export function planChanges(prev: PlanSnapshot | null, cur: PlanSnapshot) {
  if (!prev) return null;
  const cards = Object.keys(cur.cards)
    .filter((k) => k in prev.cards && prev.cards[k] !== cur.cards[k])
    .map((k) => ({ month: Number(k), delta: cur.cards[k] - prev.cards[k] }));
  if (prev.total === cur.total && cards.length === 0) return null;
  return { from: prev.total, to: cur.total, cards };
}
