import { requireContext } from "@/lib/auth";
import { loadGroup } from "@/lib/data";
import { prisma } from "@/lib/db";
import { receivables } from "@/lib/finance";
import { currentMonth, parseMonthKey } from "@/lib/month";
import { PeopleView } from "./PeopleView";

export default async function PeoplePage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const ctx = await requireContext();
  const m = parseMonthKey((await searchParams).m) ?? currentMonth();
  const [{ data }, contacts] = await Promise.all([
    loadGroup(ctx.groupId, m),
    prisma.contact.findMany({ where: { groupId: ctx.groupId }, orderBy: { name: "asc" } }),
  ]);
  const owed = receivables(data.purchases, m);

  return (
    <PeopleView
      month={m}
      contacts={contacts.map((c) => {
        const r = owed.find((o) => o.contactId === c.id);
        return {
          id: c.id,
          name: c.name,
          defaultPercent: c.defaultPercent,
          total: r?.total ?? 0,
          items: (r?.items ?? [])
            .sort((a, b) => b.part - a.part)
            .map((i) => ({
              purchase: {
                id: i.purchase.id,
                cardId: i.purchase.cardId,
                description: i.purchase.description,
                amount: i.purchase.amount,
                installments: i.purchase.installments,
                firstMonth: i.purchase.firstMonth,
                recurring: i.purchase.recurring,
                endMonth: i.purchase.endMonth,
                shared: i.purchase.shared,
                contactId: i.purchase.contactId ?? null,
                contactPercent: i.purchase.contactPercent ?? 0,
                offInvoice: i.purchase.offInvoice ?? false,
              },
              amount: i.amount,
              part: i.part,
              index: i.index,
              total: i.total,
            })),
        };
      })}
    />
  );
}
