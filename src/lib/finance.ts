// Regras de negócio puras (sem banco). Todos os valores em centavos.
import { dateInMonth, daysInMonth, isActive, toMonth } from "./month.ts";

export type SplitModeT = "INCOME" | "EQUAL" | "CUSTOM";

export interface MemberIn {
  userId: string;
  name: string;
  color: string;
  sharePercent: number;
  dailyBudget: number;
}
export interface IncomeIn {
  id: string;
  userId: string;
  description: string;
  amount: number;
  startMonth: number;
  endMonth: number | null;
}
export interface CardIn {
  id: string;
  ownerId: string;
  bank: string;
  name: string;
  color: string;
  closingDay: number;
  dueDay: number;
  limit: number;
  housing: boolean;
  archived: boolean;
}
export interface PurchaseIn {
  id: string;
  cardId: string;
  description: string;
  amount: number;
  installments: number;
  firstMonth: number;
  recurring: boolean;
  endMonth: number | null;
  shared: boolean;
  /** Pessoa de fora do grupo com quem a compra é dividida. */
  contactId?: string | null;
  /** Parte da pessoa, em % (50 ou 100). */
  contactPercent?: number;
}
export interface BillIn {
  id: string;
  payerId: string;
  title: string;
  amount: number;
  dueDay: number;
  category: string;
  shared: boolean;
  housing: boolean;
  estimated: boolean;
  icon: string;
  note: string | null;
  startMonth: number;
  endMonth: number | null;
}
export interface PaymentIn {
  kind: "BILL" | "INVOICE";
  refId: string;
  month: number;
}
export interface SettlementIn {
  month: number;
  fromId: string;
  toId: string;
  amount: number;
}
export interface GroupData {
  splitMode: SplitModeT;
  housingTarget: number;
  members: MemberIn[];
  incomes: IncomeIn[];
  cards: CardIn[];
  purchases: PurchaseIn[];
  bills: BillIn[];
  payments: PaymentIn[];
  settlements: SettlementIn[];
}

// ---------------------------------------------------------------- utilitários

/** Distribui `total` centavos segundo as frações, sem perder centavos (maiores restos). */
export function allocate(total: number, fractions: Map<string, number>): Map<string, number> {
  const out = new Map<string, number>();
  const entries = [...fractions.entries()];
  if (entries.length === 0) return out;
  const sum = entries.reduce((s, [, f]) => s + f, 0) || 1;
  let assigned = 0;
  const rema: { id: string; r: number }[] = [];
  for (const [id, f] of entries) {
    const exact = (total * f) / sum;
    const base = Math.floor(exact);
    out.set(id, base);
    assigned += base;
    rema.push({ id, r: exact - base });
  }
  rema.sort((a, b) => b.r - a.r);
  for (let i = 0; i < total - assigned; i++) {
    const id = rema[i % rema.length].id;
    out.set(id, (out.get(id) ?? 0) + 1);
  }
  return out;
}

/** Valor da parcela da compra `p` na fatura do mês `m` (ou null se não houver). */
export function installmentFor(
  p: PurchaseIn,
  m: number,
): { amount: number; index: number; total: number } | null {
  if (p.recurring) {
    if (!isActive(m, p.firstMonth, p.endMonth)) return null;
    return { amount: p.amount, index: m - p.firstMonth + 1, total: 0 };
  }
  const n = Math.max(1, p.installments);
  const idx = m - p.firstMonth;
  if (idx < 0 || idx >= n) return null;
  const base = Math.floor(p.amount / n);
  const first = p.amount - base * (n - 1);
  return { amount: idx === 0 ? first : base, index: idx + 1, total: n };
}

/** Quanto de `amount` cabe à pessoa com quem a compra é dividida (0 se não for dividida). */
export function contactPart(p: Pick<PurchaseIn, "contactId" | "contactPercent">, amount: number): number {
  if (!p.contactId) return 0;
  const pct = Math.max(0, Math.min(100, p.contactPercent ?? 0));
  return Math.round((amount * pct) / 100);
}

export interface Receivable {
  contactId: string;
  total: number;
  items: { purchase: PurchaseIn; amount: number; part: number; index: number; total: number }[];
}

/** O que cada pessoa de fora deve nas faturas do mês `m`, por compra dividida com ela. */
export function receivables(purchases: PurchaseIn[], m: number): Receivable[] {
  const by = new Map<string, Receivable>();
  for (const p of purchases) {
    if (!p.contactId) continue;
    const inst = installmentFor(p, m);
    if (!inst) continue;
    const part = contactPart(p, inst.amount);
    const r = by.get(p.contactId) ?? { contactId: p.contactId, total: 0, items: [] };
    r.total += part;
    r.items.push({ purchase: p, amount: inst.amount, part, index: inst.index, total: inst.total });
    by.set(p.contactId, r);
  }
  return [...by.values()];
}

export function invoiceItems(cardId: string, purchases: PurchaseIn[], m: number) {
  const items: { purchase: PurchaseIn; amount: number; index: number; total: number }[] = [];
  for (const p of purchases) {
    if (p.cardId !== cardId) continue;
    const inst = installmentFor(p, m);
    if (inst) items.push({ purchase: p, ...inst });
  }
  return items;
}

export function invoiceTotal(cardId: string, purchases: PurchaseIn[], m: number): number {
  return invoiceItems(cardId, purchases, m).reduce((s, i) => s + i.amount, 0);
}

export function incomeOf(userId: string, incomes: IncomeIn[], m: number): number {
  return incomes
    .filter((i) => i.userId === userId && isActive(m, i.startMonth, i.endMonth))
    .reduce((s, i) => s + i.amount, 0);
}

/** Fração de cada membro nas contas compartilhadas do mês. */
export function shareFractions(g: Pick<GroupData, "splitMode" | "members" | "incomes">, m: number) {
  const fr = new Map<string, number>();
  const ms = g.members;
  if (ms.length === 0) return fr;
  if (g.splitMode === "INCOME") {
    const inc = ms.map((mm) => incomeOf(mm.userId, g.incomes, m));
    const total = inc.reduce((a, b) => a + b, 0);
    ms.forEach((mm, i) => fr.set(mm.userId, total > 0 ? inc[i] / total : 1 / ms.length));
  } else if (g.splitMode === "CUSTOM") {
    const total = ms.reduce((s, mm) => s + Math.max(0, mm.sharePercent), 0);
    ms.forEach((mm) => fr.set(mm.userId, total > 0 ? Math.max(0, mm.sharePercent) / total : 1 / ms.length));
  } else {
    ms.forEach((mm) => fr.set(mm.userId, 1 / ms.length));
  }
  return fr;
}

const paidSet = (payments: PaymentIn[]) => new Set(payments.map((p) => `${p.kind}:${p.refId}:${p.month}`));

function cardStatus(card: CardIn, m: number, paid: boolean, today: Date): "Paga" | "Aberta" | "Fechada" {
  if (paid) return "Paga";
  const closingMonth = card.closingDay < card.dueDay ? m : m - 1;
  const closing = dateInMonth(closingMonth, card.closingDay);
  return today < closing ? "Aberta" : "Fechada";
}

/**
 * Mês da fatura em que entra uma compra feita em `date` ("AAAA-MM-DD").
 * Compras a partir do dia do fechamento vão para a fatura seguinte; se o cartão fecha
 * depois do vencimento (ex.: fecha 27, vence 4), a fatura leva o nome do mês seguinte ao fechamento.
 */
export function invoiceMonthFor(card: { closingDay: number; dueDay: number }, date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  const pm = toMonth(y, m);
  const closing = Math.min(card.closingDay, daysInMonth(pm));
  const closeMonth = d >= closing ? pm + 1 : pm;
  return card.closingDay < card.dueDay ? closeMonth : closeMonth + 1;
}

function daysBetween(a: Date, b: Date): number {
  const d1 = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const d2 = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((d2 - d1) / 86400000);
}

// ---------------------------------------------------------------- divisão da casa

export interface SharedItem {
  key: string;
  title: string;
  amount: number;
  payerId: string;
  housing: boolean;
  estimated: boolean;
  icon: string;
}

export function sharedItems(g: GroupData, m: number): SharedItem[] {
  const items: SharedItem[] = [];
  for (const b of g.bills) {
    if (!b.shared || !isActive(m, b.startMonth, b.endMonth)) continue;
    items.push({
      key: `bill:${b.id}`,
      title: b.title,
      amount: b.amount,
      payerId: b.payerId,
      housing: b.housing,
      estimated: b.estimated,
      icon: b.icon,
    });
  }
  for (const c of g.cards) {
    const total = invoiceItems(c.id, g.purchases.filter((p) => p.shared), m).reduce((s, i) => s + i.amount, 0);
    if (total <= 0) continue;
    items.push({
      key: `card:${c.id}`,
      title: c.name,
      amount: total,
      payerId: c.ownerId,
      housing: c.housing,
      estimated: false,
      icon: "card",
    });
  }
  return items.sort((a, b) => b.amount - a.amount);
}

export interface Transfer {
  fromId: string;
  toId: string;
  amount: number;
  done: boolean;
}

/** Quem deve devolver quanto para quem, para que cada um pague exatamente sua parte. */
export function transfers(paid: Map<string, number>, fair: Map<string, number>, settlements: SettlementIn[], m: number) {
  const bal: { id: string; v: number }[] = [];
  for (const [id, f] of fair) bal.push({ id, v: (paid.get(id) ?? 0) - f });
  const debt = bal.filter((b) => b.v < 0).map((b) => ({ ...b, v: -b.v })).sort((a, b) => b.v - a.v);
  const cred = bal.filter((b) => b.v > 0).sort((a, b) => b.v - a.v);
  const out: Transfer[] = [];
  let i = 0;
  let j = 0;
  while (i < debt.length && j < cred.length) {
    const amt = Math.min(debt[i].v, cred[j].v);
    if (amt > 0) {
      const fromId = debt[i].id;
      const toId = cred[j].id;
      const done = settlements.some((s) => s.month === m && s.fromId === fromId && s.toId === toId);
      out.push({ fromId, toId, amount: amt, done });
    }
    debt[i].v -= amt;
    cred[j].v -= amt;
    if (debt[i].v === 0) i++;
    if (cred[j].v === 0) j++;
  }
  return out;
}

export function division(g: GroupData, m: number) {
  const items = sharedItems(g, m);
  const total = items.reduce((s, i) => s + i.amount, 0);
  const fr = shareFractions(g, m);
  const fair = allocate(total, fr);
  const paid = new Map<string, number>();
  for (const it of items) paid.set(it.payerId, (paid.get(it.payerId) ?? 0) + it.amount);
  const perMember = g.members.map((mm) => ({
    userId: mm.userId,
    amount: fair.get(mm.userId) ?? 0,
    paid: paid.get(mm.userId) ?? 0,
    pct: (fr.get(mm.userId) ?? 0) * 100,
    paidPct: total > 0 ? ((paid.get(mm.userId) ?? 0) / total) * 100 : 0,
  }));
  return { items, total, fair, fractions: fr, perMember, transfers: transfers(paid, fair, g.settlements, m) };
}

// ---------------------------------------------------------------- saldo previsto

export function balance(g: GroupData, viewerId: string, m: number) {
  const viewer = g.members.find((mm) => mm.userId === viewerId);
  const salary = incomeOf(viewerId, g.incomes, m);
  const div = division(g, m);
  const casa = div.fair.get(viewerId) ?? 0;
  const personalBills = g.bills
    .filter((b) => !b.shared && b.payerId === viewerId && isActive(m, b.startMonth, b.endMonth))
    .reduce((s, b) => s + b.amount, 0);
  const personalCard = g.cards
    .filter((c) => c.ownerId === viewerId)
    .reduce(
      (s, c) =>
        // a parte de quem divide a compra comigo volta para mim, então não pesa no meu mês
        s + invoiceItems(c.id, g.purchases.filter((p) => !p.shared), m).reduce((a, i) => a + i.amount - contactPart(i.purchase, i.amount), 0),
      0,
    );
  const pessoais = personalBills + personalCard;
  const dia = viewer?.dailyBudget ?? 0;
  const sobra = salary - casa - pessoais - dia;
  const p = (v: number) => (salary > 0 ? (v / salary) * 100 : 0);
  return {
    salary,
    casa,
    pessoais,
    dia,
    sobra,
    pct: { casa: p(casa), pessoais: p(pessoais), dia: p(dia), sobra: p(sobra) },
    div,
  };
}

export function cardSummary(c: CardIn, purchases: PurchaseIn[], payments: PaymentIn[], m: number, today = new Date()) {
  const paid = paidSet(payments);
  {
    const invoice = invoiceTotal(c.id, purchases, m);
    const isPaid = paid.has(`INVOICE:${c.id}:${m}`);
    let outstanding = 0;
    for (const p of purchases) {
      if (p.cardId !== c.id) continue;
      if (p.recurring) {
        const inst = installmentFor(p, m);
        if (inst && !isPaid) outstanding += inst.amount;
        continue;
      }
      for (let k = 0; k < Math.max(1, p.installments); k++) {
        const mm = p.firstMonth + k;
        if (mm < m || (mm === m && isPaid)) continue;
        outstanding += installmentFor(p, mm)?.amount ?? 0;
      }
    }
    const due = dateInMonth(m, c.dueDay);
    return {
      id: c.id,
      bank: c.bank,
      name: c.name,
      color: c.color,
      invoice,
      status: cardStatus(c, m, isPaid, today),
      due: `${String(due.getDate()).padStart(2, "0")}/${String(due.getMonth() + 1).padStart(2, "0")}`,
      freeLimit: c.limit - outstanding,
      upcoming: [0, 1, 2].map((k) => ({ month: m + k, total: invoiceTotal(c.id, purchases, m + k) })),
    };
  }
}

// ---------------------------------------------------------------- dashboard

export function dashboard(g: GroupData, viewerId: string, m: number, today = new Date()) {
  const paid = paidSet(g.payments);
  const bal = balance(g, viewerId, m);
  const div = bal.div;

  // Contas a pagar (do ponto de vista de quem está logado)
  const myCards = g.cards.filter((c) => c.ownerId === viewerId && !c.archived);
  const contas = [
    ...g.bills
      .filter((b) => b.payerId === viewerId && isActive(m, b.startMonth, b.endMonth))
      .map((b) => ({
        key: `BILL:${b.id}`,
        kind: "BILL" as const,
        refId: b.id,
        title: b.title,
        amount: b.amount,
        dueDay: b.dueDay,
        estimated: b.estimated,
        paid: paid.has(`BILL:${b.id}:${m}`),
      })),
    ...myCards
      .map((c) => ({
        key: `INVOICE:${c.id}`,
        kind: "INVOICE" as const,
        refId: c.id,
        title: c.housing ? c.name || `Fatura ${c.bank}` : `Fatura ${c.bank} ${c.name}`.trim(),
        amount: invoiceTotal(c.id, g.purchases, m),
        dueDay: c.dueDay,
        estimated: false,
        paid: paid.has(`INVOICE:${c.id}:${m}`),
      }))
      .filter((i) => i.amount > 0),
  ].sort((a, b) => a.dueDay - b.dueDay || b.amount - a.amount);

  const nextUnpaid = contas.find((c) => !c.paid);
  const nextDue = nextUnpaid ? dateInMonth(m, nextUnpaid.dueDay) : null;
  const contasTotal = contas.reduce((s, c) => s + c.amount, 0);

  // Cartões
  const cartoes = myCards.map((c) => cardSummary(c, g.purchases, g.payments, m, today));

  // Moradia
  const fr = div.fractions;
  const myFr = fr.get(viewerId) ?? 0;
  const moradiaItems: { title: string; icon: string; amount: number; estimated: boolean }[] = [];
  let groupHousing = 0;
  for (const it of div.items) {
    if (!it.housing) continue;
    groupHousing += it.amount;
    moradiaItems.push({ title: it.title, icon: it.icon, amount: Math.round(it.amount * myFr), estimated: it.estimated });
  }
  for (const b of g.bills) {
    if (b.shared || !b.housing || !isActive(m, b.startMonth, b.endMonth)) continue;
    groupHousing += b.amount;
    if (b.payerId === viewerId)
      moradiaItems.push({ title: b.title, icon: b.icon, amount: b.amount, estimated: b.estimated });
  }
  const myHousing = moradiaItems.reduce((s, i) => s + i.amount, 0);
  const groupSalary = g.members.reduce((s, mm) => s + incomeOf(mm.userId, g.incomes, m), 0);

  // Destaques: contas estimadas que afetam quem está logado
  const highlights = g.bills
    .filter((b) => b.estimated && isActive(m, b.startMonth, b.endMonth) && (b.shared || b.payerId === viewerId))
    .map((b) => ({
      id: b.id,
      title: b.title,
      note: b.note,
      icon: b.icon,
      shared: b.shared,
      amount: b.amount,
      myShare: b.shared ? Math.round(b.amount * myFr) : b.amount,
    }));

  // Notificações: contas não pagas vencidas ou vencendo nos próximos 5 dias
  const notifications = contas
    .filter((c) => !c.paid)
    .map((c) => ({ ...c, days: daysBetween(today, dateInMonth(m, c.dueDay)) }))
    .filter((c) => c.days <= 5);

  return {
    month: m,
    saldo: {
      salary: bal.salary,
      casa: bal.casa,
      pessoais: bal.pessoais,
      dia: bal.dia,
      sobra: bal.sobra,
      pct: bal.pct,
    },
    divisao: {
      total: div.total,
      perMember: div.perMember,
      items: div.items.map((i) => ({ key: i.key, title: i.title, amount: i.amount, payerId: i.payerId })),
      transfers: div.transfers,
    },
    contas: {
      total: contasTotal,
      items: contas,
      paidCount: contas.filter((c) => c.paid).length,
      nextDueDay: nextUnpaid?.dueDay ?? null,
      daysUntil: nextDue ? daysBetween(today, nextDue) : null,
    },
    cartoes,
    moradia: {
      housingTarget: g.housingTarget,
      mine: { amount: myHousing, salary: bal.salary },
      group: { amount: groupHousing, salary: groupSalary },
      items: moradiaItems,
    },
    highlights,
    notifications,
  };
}

export type Dashboard = ReturnType<typeof dashboard>;
