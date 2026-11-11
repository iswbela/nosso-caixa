import "server-only";
import { prisma } from "./db";
import type { GroupData } from "./finance";

/** Compras que contam: as de faturas importadas e depois desfeitas ficam de fora. */
export const ACTIVE_PURCHASE = { OR: [{ importId: null }, { import: { undoneAt: null } }] };

/** Carrega os dados do grupo necessários para calcular o mês `m` (e alguns meses ao redor). */
export async function loadGroup(groupId: string, m: number) {
  const window = { gte: m - 72 };
  const [group, members, incomes, cards, purchases, bills, payments, settlements] = await Promise.all([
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
    }),
    prisma.bill.findMany({ where: { groupId }, orderBy: [{ dueDay: "asc" }, { amount: "desc" }] }),
    prisma.payment.findMany({ where: { groupId, month: { gte: m - 12, lte: m + 12 } } }),
    prisma.settlement.findMany({ where: { groupId, month: { gte: m - 12, lte: m + 12 } } }),
  ]);

  const data: GroupData = {
    splitMode: group.splitMode,
    housingTarget: group.housingTarget,
    members: members.map((mm) => ({
      userId: mm.userId,
      name: mm.user.name,
      color: mm.color,
      sharePercent: mm.sharePercent,
      dailyBudget: mm.dailyBudget,
    })),
    incomes,
    cards,
    purchases,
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
    index: i + 1,
  }));

  return { group, data, people };
}

export type Person = Awaited<ReturnType<typeof loadGroup>>["people"][number];
