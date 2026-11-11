import { requireContext } from "@/lib/auth";
import { loadGroup, startMonth } from "@/lib/data";
import { prisma } from "@/lib/db";
import { dashboard } from "@/lib/finance";
import { categoryBreakdown, commitments, outlook, type Insights } from "@/lib/insights";
import { parseMonthKey } from "@/lib/month";
import { dashCards } from "@/lib/widgets";
import { Dashboard } from "@/components/dashboard/Dashboard";

export default async function Home({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const ctx = await requireContext();
  const m = parseMonthKey((await searchParams).m) ?? (await startMonth(ctx.groupId, ctx.user.id));
  const slots = dashCards(ctx.membership.dashboardCards);
  const [{ group, data }, reserve] = await Promise.all([
    loadGroup(ctx.groupId, m),
    slots.includes("reserva")
      ? Promise.all([
          prisma.reserveMovement.aggregate({ where: { groupId: ctx.groupId }, _sum: { amount: true } }),
          prisma.reserveMovement.findMany({ where: { groupId: ctx.groupId }, orderBy: { date: "desc" }, take: 3 }),
        ])
      : null,
  ]);
  const d = dashboard(data, ctx.user.id, m, new Date());
  const extra: Partial<Insights> = {};
  if (slots.includes("categorias")) extra.categorias = categoryBreakdown(data, ctx.user.id, m);
  if (slots.includes("proximos")) extra.proximos = outlook(data, ctx.user.id, m);
  if (slots.includes("assinaturas")) extra.assinaturas = commitments(data, ctx.user.id, m);
  if (reserve) {
    extra.reserva = {
      total: reserve[0]._sum.amount ?? 0,
      goal: group.reserveGoal,
      recent: reserve[1].map((r) => ({ id: r.id, description: r.description, amount: r.amount, date: r.date.toISOString() })),
    };
  }
  return <Dashboard d={d} slots={slots} extra={extra} />;
}
