import { requireContext } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { loadGroup, pageMonth } from "@/lib/data";
import { incomeOf, shareFractions } from "@/lib/finance";
import { IncomeView } from "./IncomeView";

export default async function IncomePage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const ctx = await requireContext();
  const { m } = await pageMonth(ctx.groupId, ctx.user.id, (await searchParams).m);
  const { group, data, people } = await loadGroup(ctx.groupId, m);
  const terminations = await prisma.termination.findMany({
    where: { groupId: ctx.groupId },
    select: { id: true, userId: true, incomeId: true, kind: true, date: true },
    orderBy: { createdAt: "asc" },
  });
  const fr = shareFractions(data, m);
  const summary = people.map((p) => ({
    userId: p.userId,
    income: incomeOf(p.userId, data.incomes, m),
    share: (fr.get(p.userId) ?? 0) * 100,
    sharePercent: p.sharePercent,
    dailyBudget: p.dailyBudget,
    trackingStart: p.trackingStart,
    trackingAuto: p.trackingAuto,
  }));
  return <IncomeView month={m} incomes={data.incomes} summary={summary} splitMode={group.splitMode} terminations={terminations} />;
}
