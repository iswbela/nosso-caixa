// Regras de negócio puras (sem banco). Todos os valores em centavos.
import { dateInMonth, daysInMonth, isActive, monthNum, toMonth } from "./month.ts";

export type SplitModeT = "INCOME" | "EQUAL" | "CUSTOM";
/**
 * Quando a pessoa recebe o 13º. DECEMBER: inteiro em dezembro. SPLIT: metade em novembro, metade em dezembro.
 * Como os meses do app são nomeados pela fatura (um mês à frente), nas contas ele entra em janeiro
 * (DECEMBER) ou em dezembro e janeiro (SPLIT).
 */
export type ThirteenthModeT = "DECEMBER" | "SPLIT";

export interface MemberIn {
  userId: string;
  name: string;
  color: string;
  sharePercent: number;
  dailyBudget: number;
  /**
   * Primeiro mês em que o app conhece entradas e despesas da pessoa (já resolvido: o escolhido
   * por ela ou o automático). Ausente = conta todos os meses.
   */
  trackingStart?: number | null;
}
export interface IncomeIn {
  id: string;
  userId: string;
  description: string;
  amount: number;
  startMonth: number;
  endMonth: number | null;
  /** Contempla o décimo terceiro (ausente = não). */
  thirteenth?: boolean;
  thirteenthMode?: ThirteenthModeT;
  /** Não pesa na divisão proporcional (verbas de rescisão, FGTS, seguro-desemprego). */
  excludeFromSplit?: boolean;
}
export interface CardIn {
  id: string;
  ownerId: string;
  bank: string;
  name: string;
  color: string;
  design?: string;
  network?: string;
  last4?: string;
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
  /** Quando a compra foi feita (a data que aparece na fatura). */
  purchasedAt?: Date;
  /**
   * Lançamento só de controle: o valor já está dentro de outra compra da fatura (ex.: fatura importada),
   * então não soma na fatura nem no limite. Continua valendo para o que a pessoa deve.
   */
  offInvoice?: boolean;
  /** Veio do Open Finance e ainda não foi conferida com a fatura importada. Soma normalmente. */
  provisional?: boolean;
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

/**
 * Quanto a parcela pesa para o dono do cartão: o valor menos a parte da pessoa.
 * Fora da fatura o valor já foi contado em outra compra, então só desconta a parte dela.
 */
export function ownCost(p: Pick<PurchaseIn, "contactId" | "contactPercent" | "offInvoice">, amount: number): number {
  return (p.offInvoice ? 0 : amount) - contactPart(p, amount);
}

export interface Receivable {
  contactId: string;
  total: number;
  items: { purchase: PurchaseIn; amount: number; part: number; index: number; total: number }[];
}

/** O que cada pessoa de fora deve no mês `m`, por compra dividida com ela (somando ou não na fatura). */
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

/** Compras que compõem a fatura do cartão no mês `m`. Lançamentos fora da fatura não entram. */
export function invoiceItems(cardId: string, purchases: PurchaseIn[], m: number) {
  const items: { purchase: PurchaseIn; amount: number; index: number; total: number }[] = [];
  for (const p of purchases) {
    if (p.cardId !== cardId || p.offInvoice) continue;
    const inst = installmentFor(p, m);
    if (inst) items.push({ purchase: p, ...inst });
  }
  return items;
}

/** Lançamentos de controle do cartão no mês `m`: aparecem na lista, mas não somam na fatura. */
export function offInvoiceItems(cardId: string, purchases: PurchaseIn[], m: number) {
  const items: { purchase: PurchaseIn; amount: number; index: number; total: number }[] = [];
  for (const p of purchases) {
    if (p.cardId !== cardId || !p.offInvoice) continue;
    const inst = installmentFor(p, m);
    if (inst) items.push({ purchase: p, ...inst });
  }
  return items;
}

export function invoiceTotal(cardId: string, purchases: PurchaseIn[], m: number): number {
  return invoiceItems(cardId, purchases, m).reduce((s, i) => s + i.amount, 0);
}

/**
 * Quanto do décimo terceiro da renda `i` cai no mês `m` do app (0 fora de dezembro/janeiro).
 * Os meses do app seguem a fatura, um mês à frente do recebimento: o 13º recebido em novembro
 * paga as contas de dezembro, e o recebido em dezembro paga as de janeiro.
 * Em duas parcelas, a 1ª leva a metade arredondada para baixo e a 2ª o resto,
 * para o 13º somar exatamente um salário.
 */
export function thirteenthIn(i: IncomeIn, m: number): number {
  if (!i.thirteenth || !isActive(m, i.startMonth, i.endMonth)) return 0;
  const mn = monthNum(m);
  if (i.thirteenthMode === "SPLIT") {
    const first = Math.floor(i.amount / 2);
    if (mn === 12) return first;
    if (mn === 1) return i.amount - first;
    return 0;
  }
  return mn === 1 ? i.amount : 0;
}

/** Valor da renda `i` no mês `m`, já com o décimo terceiro quando houver. */
export function incomeIn(i: IncomeIn, m: number): number {
  if (!isActive(m, i.startMonth, i.endMonth)) return 0;
  return i.amount + thirteenthIn(i, m);
}

export function incomeOf(userId: string, incomes: IncomeIn[], m: number): number {
  return incomes.filter((i) => i.userId === userId).reduce((s, i) => s + incomeIn(i, m), 0);
}

/** Fração de cada membro nas contas compartilhadas do mês. */
export function shareFractions(g: Pick<GroupData, "splitMode" | "members" | "incomes">, m: number) {
  const fr = new Map<string, number>();
  const ms = g.members;
  if (ms.length === 0) return fr;
  if (g.splitMode === "INCOME") {
    // entradas pontuais como a rescisão contam no caixa, mas não mudam quanto cada um paga da casa
    const forSplit = g.incomes.filter((i) => !i.excludeFromSplit);
    const inc = ms.map((mm) => incomeOf(mm.userId, forSplit, m));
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

/**
 * Mês em que o app abre: o da fatura ainda aberta hoje (a mais próxima, se houver vários cartões).
 * Sem cartões, cai no mês do calendário.
 */
export function openInvoiceMonth(cards: { closingDay: number; dueDay: number }[], today: string): number {
  if (cards.length === 0) {
    const [y, m] = today.split("-").map(Number);
    return toMonth(y, m);
  }
  return Math.min(...cards.map((c) => invoiceMonthFor(c, today)));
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

// ---------------------------------------------------------------- início do acompanhamento

/**
 * Primeiro mês em que o app conhece as despesas da pessoa: o da primeira fatura importada
 * dos cartões dela ou o mês em que ela entrou no grupo, o que vier antes. Antes disso só a
 * renda é conhecida, e a sobra desses meses seria o salário inteiro.
 */
export function autoTrackingStart(joinedMonth: number, importMonths: number[]): number {
  return Math.min(joinedMonth, ...importMonths);
}

/** Mês de início de cada pessoa (`null` = conta todos os meses). */
export function trackingStartOf(g: GroupData, userId: string): number | null {
  return g.members.find((mm) => mm.userId === userId)?.trackingStart ?? null;
}

/** O mês `m` já entra nas contas dessas pessoas? Para um grupo, vale só quando todas já começaram. */
export function isTracked(g: GroupData, userIds: string | string[], m: number): boolean {
  return [userIds].flat().every((id) => {
    const s = trackingStartOf(g, id);
    return s == null || m >= s;
  });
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
    .reduce((s, c) => {
      const own = g.purchases.filter((p) => !p.shared);
      // a parte de quem divide a compra comigo volta para mim, então não pesa no meu mês
      return s + [...invoiceItems(c.id, own, m), ...offInvoiceItems(c.id, own, m)].reduce((a, i) => a + ownCost(i.purchase, i.amount), 0);
    }, 0);
  const pessoais = personalBills + personalCard;
  const dia = viewer?.dailyBudget ?? 0;
  const sobra = salary - casa - pessoais - dia;
  const p = (v: number) => (salary > 0 ? (v / salary) * 100 : 0);
  return {
    /** false = mês antes do início do acompanhamento: há renda, mas as despesas não foram registradas */
    tracked: isTracked(g, viewerId, m),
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
      if (p.cardId !== c.id || p.offInvoice) continue;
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
      design: c.design ?? "",
      network: c.network ?? "",
      last4: c.last4 ?? "",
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
      tracked: bal.tracked,
      since: trackingStartOf(g, viewerId),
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
