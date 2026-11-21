import { requireContext } from "@/lib/auth";
import { loadGroup, pageMonth } from "@/lib/data";
import { cardSummary, invoiceItems, invoiceTotal, offInvoiceItems } from "@/lib/finance";
import { purchaseTime } from "@/lib/purchase-time";
import { CardsView } from "./CardsView";

/** Dia da compra (AAAA-MM-DD) no fuso de Brasília: datas da fatura ficam ao meio-dia UTC, as manuais na hora em que foram lançadas. */
const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" });

export default async function CardsPage({ searchParams }: { searchParams: Promise<{ m?: string; card?: string }> }) {
  const ctx = await requireContext();
  const sp = await searchParams;
  const { m } = await pageMonth(ctx.groupId, ctx.user.id, sp.m);
  const { data } = await loadGroup(ctx.groupId, m);
  const today = new Date();
  const row = (i: ReturnType<typeof invoiceItems>[number]) => ({
    purchase: {
      ...i.purchase,
      splitMode: i.purchase.splitMode ?? "EQUAL",
      ownerWeight: i.purchase.ownerWeight ?? 1,
      splits: i.purchase.splits ?? [],
      offInvoice: i.purchase.offInvoice ?? false,
      provisional: i.purchase.provisional ?? false,
    },
    day: dayKey.format(i.purchase.purchasedAt ?? today),
    time: purchaseTime(i.purchase.purchasedAt),
    amount: i.amount,
    index: i.index,
    total: i.total,
  });
  const cards = data.cards
    .filter((c) => !c.archived)
    .sort((a, b) => Number(b.ownerId === ctx.user.id) - Number(a.ownerId === ctx.user.id))
    .map((c) => ({
      ...cardSummary(c, data.purchases, data.payments, m, today),
      raw: c,
      // gráfico de próximas faturas: o mês em tela e os 7 seguintes
      timeline: Array.from({ length: 8 }, (_, k) => ({ month: m + k, total: invoiceTotal(c.id, data.purchases, m + k) })),
      paid: data.payments.some((p) => p.kind === "INVOICE" && p.refId === c.id && p.month === m),
      items: invoiceItems(c.id, data.purchases, m).map(row),
      // lançamentos de controle: aparecem na lista, mas não somam na fatura
      offItems: offInvoiceItems(c.id, data.purchases, m).map(row),
    }));
  const archived = data.cards.filter((c) => c.archived);
  return <CardsView month={m} cards={cards} archived={archived} initialCard={sp.card} />;
}
