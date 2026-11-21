import "server-only";
import { prisma } from "./db";
import { autoTrackingStart, openInvoiceMonth, type GroupData } from "./finance";
import { parseMonthKey } from "./month";

/** Compras que contam: as de faturas importadas e depois desfeitas ficam de fora. */
export const ACTIVE_PURCHASE = { OR: [{ importId: null }, { import: { undoneAt: null } }] };

/** Campos de cada pessoa da divisão de uma compra. */
export const SPLIT_SELECT = { contactId: true, userId: true, weight: true, amount: true } as const;

/** Carrega os dados do grupo necessários para calcular o mês `m` (e alguns meses ao redor). */
export async function loadGroup(groupId: string, m: number) {
  const window = { gte: m - 72 };
  const [group, members, incomes, cards, purchases, bills, payments, settlements, imports] = await Promise.all([
    prisma.group.findUniqueOrThrow({ where: { id: groupId } }),
    prisma.membership.findMany({
      where: { groupId },
      include: { user: { select: { id: true, name: true, email: true } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.income.findMany({ where: { groupId }, orderBy: { createdAt: "asc" } }),
    prisma.card.findMany({ where: { groupId }, orderBy: { createdAt: "asc" } }),
    prisma.cardPurchase.findMany({
      where: { groupId, AND: [ACTIVE_PURCHASE, { OR: [{ recurring: true }, { firstMonth: window }] }] },
      orderBy: { purchasedAt: "desc" },
      include: { splits: { select: SPLIT_SELECT, orderBy: { id: "asc" } } },
    }),
    prisma.bill.findMany({ where: { groupId }, orderBy: [{ dueDay: "asc" }, { amount: "desc" }] }),
    prisma.payment.findMany({ where: { groupId, month: { gte: m - 12, lte: m + 12 } } }),
    prisma.settlement.findMany({ where: { groupId, month: { gte: m - 12, lte: m + 12 } } }),
    prisma.statementImport.findMany({ where: { groupId, undoneAt: null }, select: { cardId: true, invoiceMonth: true } }),
  ]);

  // início do acompanhamento: o escolhido pela pessoa ou o automático (1ª fatura importada ou entrada no grupo)
  const tracking = new Map(
    members.map((mm) => {
      const own = cards.filter((c) => c.ownerId === mm.userId);
      const ownIds = new Set(own.map((c) => c.id));
      const joined = openInvoiceMonth(own.length ? own : cards, todayKey.format(mm.createdAt));
      const auto = autoTrackingStart(joined, imports.filter((i) => ownIds.has(i.cardId)).map((i) => i.invoiceMonth));
      return [mm.userId, { auto, start: mm.trackingStart ?? auto }];
    }),
  );

  const memberIds = new Set(members.map((mm) => mm.userId));
  const data: GroupData = {
    splitMode: group.splitMode,
    housingTarget: group.housingTarget,
    members: members.map((mm) => ({
      userId: mm.userId,
      name: mm.user.name,
      color: mm.color,
      sharePercent: mm.sharePercent,
      dailyBudget: mm.dailyBudget,
      trackingStart: tracking.get(mm.userId)!.start,
    })),
    incomes,
    cards,
    // quem saiu do grupo ou é o próprio dono do cartão não divide a compra: a parte volta para quem pagou
    purchases: purchases.map((p) => {
      const owner = cards.find((c) => c.id === p.cardId)?.ownerId;
      const ok = p.splits.filter((s) => !s.userId || (s.userId !== owner && memberIds.has(s.userId)));
      return ok.length === p.splits.length ? p : { ...p, splits: ok };
    }),
    bills: bills.map((b) => ({ ...b, category: b.category })),
    payments,
    settlements,
  };

  const people = members.map((mm, i) => ({
    userId: mm.userId,
    name: mm.user.name,
    email: mm.user.email,
    color: mm.color,
    role: mm.role,
    sharePercent: mm.sharePercent,
    dailyBudget: mm.dailyBudget,
    /** início escolhido pela pessoa (null = automático) */
    trackingStart: mm.trackingStart,
    trackingAuto: tracking.get(mm.userId)!.auto,
    index: i + 1,
  }));

  return { group, data, people };
}

export type Person = Awaited<ReturnType<typeof loadGroup>>["people"][number];

const todayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" });

/** Mês padrão das telas (sem ?m=): a fatura aberta hoje dos cartões da pessoa (ou do grupo, se ela não tiver). */
export function startMonthOf(cards: { ownerId: string; closingDay: number; dueDay: number }[], userId: string): number {
  const mine = cards.filter((c) => c.ownerId === userId);
  return openInvoiceMonth(mine.length ? mine : cards, todayKey.format(new Date()));
}

export async function startMonth(groupId: string, userId: string): Promise<number> {
  const cards = await prisma.card.findMany({ where: { groupId, archived: false }, select: { ownerId: true, closingDay: true, dueDay: true } });
  return startMonthOf(cards, userId);
}

/**
 * Primeiro mês que as telas mostram: o da primeira fatura importada dos cartões da pessoa
 * (ou o início do acompanhamento escolhido, se for depois). Sem fatura própria, o início do
 * acompanhamento, que aí é o mês em que ela entrou no grupo. Antes disso o app não conhece as despesas.
 */
export async function firstMonth(groupId: string, userId: string): Promise<number | null> {
  const [mm, cards, own] = await Promise.all([
    prisma.membership.findFirst({ where: { groupId, userId }, select: { trackingStart: true, createdAt: true } }),
    prisma.card.findMany({ where: { groupId }, select: { ownerId: true, closingDay: true, dueDay: true } }),
    prisma.statementImport.findFirst({
      where: { groupId, undoneAt: null, card: { ownerId: userId } },
      orderBy: { invoiceMonth: "asc" },
      select: { invoiceMonth: true },
    }),
  ]);
  if (!mm) return null;
  if (own) return Math.max(own.invoiceMonth, mm.trackingStart ?? -Infinity);
  if (mm.trackingStart != null) return mm.trackingStart;
  const mine = cards.filter((c) => c.ownerId === userId);
  return openInvoiceMonth(mine.length ? mine : cards, todayKey.format(mm.createdAt));
}

/** Mês da tela: o pedido na URL ou o da fatura aberta, nunca antes da primeira fatura importada. */
export async function pageMonth(groupId: string, userId: string, raw: string | undefined) {
  const [first, start] = await Promise.all([firstMonth(groupId, userId), startMonth(groupId, userId)]);
  const m = parseMonthKey(raw) ?? start;
  return { m: first == null ? m : Math.max(m, first), first };
}
