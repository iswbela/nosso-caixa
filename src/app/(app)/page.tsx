import { requireContext } from "@/lib/auth";
import { loadGroup, pageMonth } from "@/lib/data";
import { prisma } from "@/lib/db";
import { dashboard } from "@/lib/finance";
import { commitments, outlook, purchasesByCategory, type Insights } from "@/lib/insights";
import { listPlans, loadPlanGlance } from "@/lib/plan-data";
import { dashSlots, planOf, widgetOf } from "@/lib/widgets";
import { Dashboard } from "@/components/dashboard/Dashboard";

export default async function Home({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const ctx = await requireContext();
  const { m } = await pageMonth(ctx.groupId, ctx.user.id, (await searchParams).m);
  const raw = dashSlots(ctx.membership.dashboardCards);
  const slots = raw.map((s) => widgetOf(s)!);
  const planIds = [...new Set(raw.map(planOf).filter((id): id is string => !!id))];
  const [{ group, data }, reserve, rules, glances, plans] = await Promise.all([
    loadGroup(ctx.groupId, m),
    // a reserva geral também entra quando o plano escolhido não existe mais
    slots.includes("reserva")
      ? Promise.all([
          prisma.reserveMovement.aggregate({ where: { groupId: ctx.groupId }, _sum: { amount: true } }),
          prisma.reserveMovement.findMany({ where: { groupId: ctx.groupId }, orderBy: { date: "desc" }, take: 3 }),
        ])
      : null,
    slots.includes("categorias") ? prisma.categoryRule.findMany({ where: { groupId: ctx.groupId }, select: { keyword: true, category: true, subcategoryId: true } }) : null,
    Promise.all(planIds.map((id) => loadPlanGlance(ctx.groupId, ctx.user.id, id))),
    listPlans(ctx.groupId, ctx.user.id),
  ]);
  const d = dashboard(data, ctx.user.id, m, new Date());
  const extra: Partial<Insights> = {};
  if (rules) {
    const { total, items } = purchasesByCategory(data, ctx.user.id, m, rules, "mine");
    extra.categorias = { total, items };
  }
  if (slots.includes("proximos")) extra.proximos = outlook(data, ctx.user.id, m);
  if (slots.includes("assinaturas")) extra.assinaturas = commitments(data, ctx.user.id, m);
  if (reserve) {
    extra.reserva = {
      total: reserve[0]._sum.amount ?? 0,
      goal: group.reserveGoal,
      recent: reserve[1].map((r) => ({ id: r.id, description: r.description, amount: r.amount, date: r.date.toISOString() })),
    };
  }
  extra.planos = Object.fromEntries(glances.filter((g) => g != null).map((g) => [g.id, g]));
  return <Dashboard d={d} raw={raw} extra={extra} plans={plans} />;
}
