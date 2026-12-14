import "server-only";
import { prisma } from "./db";
import { loadGroup } from "./data";
import { isTracked } from "./finance";
import { currentMonth } from "./month";
import { loadFx } from "./fx-data";
import { basisMonth, EMPTY_DETAILS, firstMonthCovering, planCost, projectPlan, PLAN_MAX_MONTHS, type BasisMonth, type PlanDetails, type PlanExtra, type PlanOneOff, type PlanScopeT, type PlanSnapshot } from "./plan";

export interface BoxLite {
  id: string;
  name: string;
  goal: number;
  targetMonth: number | null;
  balance: number;
  /** plano ligado a esta caixinha, quando houver */
  planId: string | null;
  planName: string | null;
}

/** Caixinhas do grupo com o saldo de cada uma. Planos "só meus" de outra pessoa não aparecem pelo nome. */
export async function loadBoxes(groupId: string, viewerId: string): Promise<BoxLite[]> {
  const [boxes, sums] = await Promise.all([
    prisma.reserveBox.findMany({
      where: { groupId },
      orderBy: { createdAt: "asc" },
      include: { plan: { select: { id: true, name: true, scope: true, createdById: true } } },
    }),
    prisma.reserveMovement.groupBy({ by: ["boxId"], where: { groupId, boxId: { not: null } }, _sum: { amount: true } }),
  ]);
  const bal = new Map(sums.map((s) => [s.boxId, s._sum.amount ?? 0]));
  return boxes.map((b) => {
    const visible = b.plan && (b.plan.scope === "GROUP" || b.plan.createdById === viewerId);
    return {
      id: b.id,
      name: b.name,
      goal: b.goal,
      targetMonth: b.targetMonth,
      balance: bal.get(b.id) ?? 0,
      planId: b.plan ? (visible ? b.plan.id : "") : null,
      planName: visible ? b.plan!.name : null,
    };
  });
}

/**
 * O que o app já sabe, mês a mês, para o planejamento: de 6 meses atrás (para as médias)
 * até o limite de um plano, só para quem está logado ("ME") e para o grupo todo ("GROUP").
 */
export async function loadPlanBasis(groupId: string, viewerId: string, from?: number) {
  const today = new Date();
  const m0 = currentMonth(today);
  const { data } = await loadGroup(groupId, m0);
  const start = Math.min(from ?? m0, m0) - 6;
  const end = Math.max(from ?? m0, m0) + PLAN_MAX_MONTHS;
  const months = Array.from({ length: end - start + 1 }, (_, k) => start + k);
  const everyone = data.members.map((mm) => mm.userId);
  // meses passados antes do início do acompanhamento só têm renda: ficam de fora das médias
  const known = (ids: string[]) => months.filter((m) => m >= m0 || isTracked(data, ids, m));
  const basis: Record<PlanScopeT, BasisMonth[]> = {
    ME: known([viewerId]).map((m) => basisMonth(data, [viewerId], m, today)),
    GROUP: known(everyone).map((m) => basisMonth(data, everyone, m, today)),
  };
  const dailyBudget: Record<PlanScopeT, number> = {
    ME: data.members.find((mm) => mm.userId === viewerId)?.dailyBudget ?? 0,
    GROUP: data.members.reduce((s, mm) => s + mm.dailyBudget, 0),
  };
  return { m0, basis, dailyBudget, members: data.members.length };
}

export interface PlanLite {
  id: string;
  kind: string;
  name: string;
  scope: PlanScopeT;
  startMonth: number;
  targetMonth: number;
  cost: number | null;
  saved: number;
  monthlySpend: number;
  extras: PlanExtra[];
  oneOffs: PlanOneOff[];
  countLikely: boolean;
  snapshot: PlanSnapshot | null;
  /** orçamento em itens e opções de intercâmbio, quando o plano tem */
  details: PlanDetails | null;
  boxId: string | null;
}

type PlanRow = Awaited<ReturnType<typeof prisma.plan.findFirstOrThrow>>;

export function planLite(p: PlanRow): PlanLite {
  return {
    id: p.id,
    kind: p.kind,
    name: p.name,
    scope: p.scope,
    startMonth: p.startMonth,
    targetMonth: p.targetMonth,
    cost: p.cost,
    saved: p.saved,
    monthlySpend: p.monthlySpend,
    extras: (p.extras ?? []) as unknown as PlanExtra[],
    oneOffs: (p.oneOffs ?? []) as unknown as PlanOneOff[],
    countLikely: p.countLikely,
    snapshot: (p.snapshot ?? null) as unknown as PlanSnapshot | null,
    details: p.details ? { ...EMPTY_DETAILS, ...(p.details as unknown as Partial<PlanDetails>) } : null,
    boxId: p.boxId,
  };
}

/** Planos que quem está logado pode ver: os do grupo e os "só meus". */
export const visiblePlans = (groupId: string, viewerId: string) => ({ groupId, OR: [{ scope: "GROUP" as const }, { createdById: viewerId }] });

/** Resumo de um planejamento para o card Reserva da visão geral. */
export interface PlanGlance {
  id: string;
  name: string;
  targetMonth: number;
  /** "vocês" quando o plano é do grupo e o grupo tem mais de uma pessoa */
  plural: boolean;
  /** quanto deve haver no mês do plano */
  total: number;
  /** quanto vai custar (pela cotação de hoje, quando o plano é em moeda estrangeira) */
  cost: number | null;
  /** quando o dinheiro não chega no mês do plano: o primeiro mês em que chega */
  fitMonth: number | null;
  box: { name: string; balance: number; goal: number } | null;
}

/** Os planejamentos que quem está logado vê, para escolher no card Reserva. */
export async function listPlans(groupId: string, viewerId: string) {
  return prisma.plan.findMany({ where: visiblePlans(groupId, viewerId), orderBy: { targetMonth: "asc" }, select: { id: true, name: true, targetMonth: true } });
}

/** Mesma conta da página do planejamento, resumida. null quando o plano não existe mais ou não é visível. */
export async function loadPlanGlance(groupId: string, viewerId: string, planId: string): Promise<PlanGlance | null> {
  const row = await prisma.plan.findFirst({ where: { id: planId, ...visiblePlans(groupId, viewerId) } });
  if (!row) return null;
  const plan = planLite(row);
  const [{ m0, basis, members }, fx, boxes] = await Promise.all([loadPlanBasis(groupId, viewerId, plan.startMonth), loadFx(), loadBoxes(groupId, viewerId)]);
  const b = basis[plan.scope];
  const proj = projectPlan(b, plan);
  const total = plan.countLikely ? proj.withLikely : proj.certain;
  const cost = planCost(plan, fx.rates);
  const fitMonth =
    cost != null && cost > 0 && total < cost
      ? firstMonthCovering(projectPlan(b, { ...plan, targetMonth: plan.startMonth + PLAN_MAX_MONTHS }).months, cost, plan.countLikely, Math.max(m0, plan.startMonth))
      : null;
  const box = boxes.find((x) => x.id === plan.boxId);
  return {
    id: plan.id,
    name: plan.name,
    targetMonth: plan.targetMonth,
    plural: plan.scope === "GROUP" && members > 1,
    total,
    cost,
    fitMonth,
    box: box ? { name: box.name, balance: box.balance, goal: box.goal || cost || 0 } : null,
  };
}
