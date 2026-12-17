// Dados dos cards opcionais da visão geral. Regras puras (sem banco), valores em centavos.
import { balance, installmentFor, memberPart, ownCost, shareFractions, type GroupData, type PurchaseIn } from "./finance.ts";
import { categoryOf, subcategoryOf, type CategoryRuleIn, type PurchaseCategory } from "./categories.ts";
import type { PlanGlance } from "./plan-data.ts";

/** Parte de quem está logado em uma parcela/cobrança do cartão (ou null se não lhe diz respeito). */
export function myPart(g: GroupData, viewerId: string, p: PurchaseIn, amount: number, myFr: number): number | null {
  const card = g.cards.find((c) => c.id === p.cardId);
  if (!card) return null;
  if (p.shared && !p.offInvoice) return Math.round(amount * myFr);
  // compra de outra pessoa do grupo dividida comigo: a minha parte é minha (devolvo no acerto)
  if (card.ownerId !== viewerId) return (p.splits ?? []).some((s) => s.userId === viewerId) ? memberPart(p, amount, viewerId) : null;
  // fora da fatura o valor já está em outra compra: aqui só entra (negativa) a parte da pessoa
  return ownCost(p, amount);
}

/**
 * O que é cada compra do cartão no mês `m`, por categoria.
 * `mine`: a parte de quem está logado (o que é dela de verdade, em todos os cartões do grupo).
 * `invoice`: o valor inteiro das compras nas faturas dos cartões dela, como está no banco.
 */
export type CategoryView = "mine" | "invoice";

export function purchasesByCategory(g: GroupData, viewerId: string, m: number, rules: CategoryRuleIn[], view: CategoryView) {
  const myFr = shareFractions(g, m).get(viewerId) ?? 0;
  const rows: { id: string; category: PurchaseCategory; subcategoryId: string | null; amount: number }[] = [];
  for (const p of g.purchases) {
    const inst = installmentFor(p, m);
    if (!inst) continue;
    let v: number | null;
    if (view === "mine") v = myPart(g, viewerId, p, inst.amount, myFr);
    else v = !p.offInvoice && g.cards.find((c) => c.id === p.cardId)?.ownerId === viewerId ? inst.amount : null;
    if (v == null || v <= 0) continue;
    rows.push({ id: p.id, category: categoryOf(p, rules), subcategoryId: subcategoryOf(p, rules), amount: v });
  }
  const by = new Map<PurchaseCategory, number>();
  const bySub = new Map<PurchaseCategory, Map<string, number>>();
  for (const r of rows) {
    by.set(r.category, (by.get(r.category) ?? 0) + r.amount);
    if (!r.subcategoryId) continue;
    const s = bySub.get(r.category) ?? new Map<string, number>();
    s.set(r.subcategoryId, (s.get(r.subcategoryId) ?? 0) + r.amount);
    bySub.set(r.category, s);
  }
  // `subs`: quanto de cada subcategoria há dentro da categoria (o resto não tem subcategoria)
  const items = [...by.entries()]
    .map(([key, amount]) => ({ key, amount, subs: [...(bySub.get(key) ?? [])].map(([id, v]) => ({ id, amount: v })).sort((a, b) => b.amount - a.amount) }))
    .sort((a, b) => b.amount - a.amount);
  return { total: items.reduce((s, i) => s + i.amount, 0), items, rows };
}

/** Sobra prevista de quem está logado nos próximos `n` meses, a partir de `m`. */
export function outlook(g: GroupData, viewerId: string, m: number, n = 6) {
  return Array.from({ length: n }, (_, k) => {
    const b = balance(g, viewerId, m + k);
    return { month: m + k, salary: b.salary, spent: b.casa + b.pessoais + b.dia, sobra: b.sobra };
  });
}

/** Assinaturas (compras recorrentes) e parcelamentos em aberto que pesam no mês de quem está logado. */
export function commitments(g: GroupData, viewerId: string, m: number) {
  const myFr = shareFractions(g, m).get(viewerId) ?? 0;
  const subs: { id: string; title: string; amount: number; shared: boolean }[] = [];
  const inst: { id: string; title: string; amount: number; index: number; total: number; lastMonth: number; remaining: number }[] = [];

  for (const p of g.purchases) {
    const cur = installmentFor(p, m);
    if (!cur) continue;
    const mine = myPart(g, viewerId, p, cur.amount, myFr);
    if (mine == null || mine <= 0) continue;
    if (p.recurring) {
      subs.push({ id: p.id, title: p.description, amount: mine, shared: p.shared });
    } else if (cur.total > 1) {
      let remaining = 0;
      for (let k = cur.index; k < cur.total; k++) {
        const next = installmentFor(p, p.firstMonth + k);
        if (next) remaining += myPart(g, viewerId, p, next.amount, myFr) ?? 0;
      }
      inst.push({ id: p.id, title: p.description, amount: mine, index: cur.index, total: cur.total, lastMonth: p.firstMonth + cur.total - 1, remaining });
    }
  }
  subs.sort((a, b) => b.amount - a.amount);
  inst.sort((a, b) => a.lastMonth - b.lastMonth || b.amount - a.amount);
  return {
    subscriptions: subs,
    subscriptionsTotal: subs.reduce((s, i) => s + i.amount, 0),
    installments: inst,
    installmentsTotal: inst.reduce((s, i) => s + i.amount, 0),
    /** o que ainda falta pagar das parcelas, depois deste mês */
    remaining: inst.reduce((s, i) => s + i.remaining, 0),
  };
}

export type Insights = {
  /** compras do cartão no mês, sua parte, por categoria */
  categorias: { total: number; items: { key: PurchaseCategory; amount: number; subs: { id: string; amount: number }[] }[] };
  proximos: ReturnType<typeof outlook>;
  assinaturas: ReturnType<typeof commitments>;
  reserva: { total: number; goal: number; recent: { id: string; description: string; amount: number; date: string }[] };
  /** planejamentos escolhidos no card Reserva, por id */
  planos: Record<string, PlanGlance>;
};
