import { requireContext } from "@/lib/auth";
import { loadGroup, startMonth } from "@/lib/data";
import { incomeOf, shareFractions } from "@/lib/finance";
import { parseMonthKey } from "@/lib/month";
import { IncomeView } from "./IncomeView";

export default async function IncomePage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const ctx = await requireContext();
  const m = parseMonthKey((await searchParams).m) ?? (await startMonth(ctx.groupId, ctx.user.id));
  const { group, data, people } = await loadGroup(ctx.groupId, m);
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
  return <IncomeView month={m} incomes={data.incomes} summary={summary} splitMode={group.splitMode} />;
}
