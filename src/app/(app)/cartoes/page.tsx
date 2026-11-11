import { requireContext } from "@/lib/auth";
import { loadGroup } from "@/lib/data";
import { cardSummary, invoiceItems } from "@/lib/finance";
import { currentMonth, parseMonthKey } from "@/lib/month";
import { CardsView } from "./CardsView";

export default async function CardsPage({ searchParams }: { searchParams: Promise<{ m?: string; card?: string }> }) {
  const ctx = await requireContext();
  const sp = await searchParams;
  const m = parseMonthKey(sp.m) ?? currentMonth();
  const { data } = await loadGroup(ctx.groupId, m);
  const today = new Date();
  const cards = data.cards
    .filter((c) => !c.archived)
    .sort((a, b) => Number(b.ownerId === ctx.user.id) - Number(a.ownerId === ctx.user.id))
    .map((c) => ({
      ...cardSummary(c, data.purchases, data.payments, m, today),
      raw: c,
      paid: data.payments.some((p) => p.kind === "INVOICE" && p.refId === c.id && p.month === m),
      items: invoiceItems(c.id, data.purchases, m).map((i) => ({
        purchase: { ...i.purchase, contactId: i.purchase.contactId ?? null, contactPercent: i.purchase.contactPercent ?? 0 },
        amount: i.amount,
        index: i.index,
        total: i.total,
      })),
    }));
  const archived = data.cards.filter((c) => c.archived);
  return <CardsView month={m} cards={cards} archived={archived} initialCard={sp.card} />;
}
