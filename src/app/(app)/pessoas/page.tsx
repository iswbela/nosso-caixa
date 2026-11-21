import { requireContext } from "@/lib/auth";
import { loadGroup, pageMonth } from "@/lib/data";
import { prisma } from "@/lib/db";
import { receivables } from "@/lib/finance";
import { PeopleView } from "./PeopleView";

/** Dia da compra (AAAA-MM-DD) no fuso de Brasília, igual à tela de cartões. */
const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" });

export default async function PeoplePage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const ctx = await requireContext();
  const { m } = await pageMonth(ctx.groupId, ctx.user.id, (await searchParams).m);
  const [{ data }, contacts] = await Promise.all([
    loadGroup(ctx.groupId, m),
    prisma.contact.findMany({ where: { groupId: ctx.groupId }, orderBy: { name: "asc" } }),
  ]);
  const owed = receivables(data.purchases, m);
  const today = new Date();

  return (
    <PeopleView
      month={m}
      contacts={contacts.map((c) => {
        const r = owed.find((o) => o.contactId === c.id);
        return {
          id: c.id,
          name: c.name,
          defaultPercent: c.defaultPercent,
          photo: c.photo,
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
                splitMode: i.purchase.splitMode ?? "EQUAL",
                ownerWeight: i.purchase.ownerWeight ?? 1,
                splits: i.purchase.splits ?? [],
                offInvoice: i.purchase.offInvoice ?? false,
              },
              day: dayKey.format(i.purchase.purchasedAt ?? today),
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
