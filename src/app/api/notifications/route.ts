import { apiContext, handler, json } from "@/lib/api";
import { loadGroup } from "@/lib/data";
import { dashboard } from "@/lib/finance";
import { currentMonth } from "@/lib/month";
import { prisma } from "@/lib/db";
import { pendingAlerts } from "@/lib/alerts";

export const dynamic = "force-dynamic";

/**
 * Contas do usuário não pagas, vencidas neste mês ou vencendo nos próximos 5 dias,
 * e os alertas de gastos futuros do grupo ainda não resolvidos (vencidos continuam aparecendo).
 */
export const GET = handler(async () => {
  const ctx = await apiContext();
  const m = currentMonth();
  const today = new Date();
  const [{ data }, alerts] = await Promise.all([
    loadGroup(ctx.groupId, m),
    prisma.alert.findMany({ where: { groupId: ctx.groupId, resolvedAt: null } }),
  ]);
  const items = [m, m + 1].flatMap((mm) =>
    dashboard(data, ctx.user.id, mm, today).notifications.map((n) => ({
      key: `${n.key}:${mm}`,
      kind: n.kind,
      refId: n.refId,
      title: n.title,
      amount: n.amount,
      days: n.days,
      month: mm,
    })),
  );
  return json({
    items: items.sort((a, b) => a.days - b.days),
    alerts: pendingAlerts(alerts, today).map((a) => ({ ...a, dueDate: a.dueDate?.toISOString().slice(0, 10) ?? null })),
  });
});
