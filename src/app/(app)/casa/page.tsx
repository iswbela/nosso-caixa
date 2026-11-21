import { requireContext } from "@/lib/auth";
import { loadGroup, pageMonth } from "@/lib/data";
import { division, itemShare } from "@/lib/finance";
import { HouseView } from "./HouseView";

export default async function HousePage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const ctx = await requireContext();
  const { m } = await pageMonth(ctx.groupId, ctx.user.id, (await searchParams).m);
  const { group, data, people } = await loadGroup(ctx.groupId, m);
  const div = division(data, m);
  const mine = div.fractions.get(ctx.user.id) ?? 0;
  const paid = new Set(data.payments.map((p) => `${p.kind}:${p.refId}:${p.month}`));
  const dueOf = (key: string) => {
    const [kind, id] = key.split(":");
    return kind === "bill" ? data.bills.find((b) => b.id === id)?.dueDay : data.cards.find((c) => c.id === id)?.dueDay;
  };
  const bills = div.items.map((i) => {
    const [kind, refId] = i.key.split(":");
    const k = kind === "bill" ? "BILL" : "INVOICE";
    return {
      key: i.key,
      kind: k as "BILL" | "INVOICE",
      refId,
      title: i.title,
      amount: i.amount,
      payerId: i.payerId,
      estimated: i.estimated,
      dueDay: dueOf(i.key) ?? 1,
      paid: paid.has(`${k}:${refId}:${m}`),
      share: itemShare(i, ctx.user.id, mine),
    };
  });
  return (
    <HouseView
      month={m}
      group={{ name: group.name, housingTarget: group.housingTarget }}
      members={people.map((p) => ({ userId: p.userId, name: p.name, email: p.email, color: p.color, role: p.role }))}
      division={{ total: div.total, perMember: div.perMember, items: div.items, transfers: div.transfers }}
      bills={bills.sort((a, b) => a.dueDay - b.dueDay || b.amount - a.amount)}
      splitMode={data.splitMode}
    />
  );
}
