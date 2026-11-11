import { apiContext, handler, json } from "@/lib/api";
import { loadGroup } from "@/lib/data";
import { dashboard } from "@/lib/finance";
import { currentMonth } from "@/lib/month";

export const dynamic = "force-dynamic";

/** Contas do usuário não pagas, vencidas neste mês ou vencendo nos próximos 5 dias. */
export const GET = handler(async () => {
  const ctx = await apiContext();
  const m = currentMonth();
  const { data } = await loadGroup(ctx.groupId, m);
  const today = new Date();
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
  return json({ items: items.sort((a, b) => a.days - b.days) });
});
