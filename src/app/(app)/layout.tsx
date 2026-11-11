import { Suspense } from "react";
import { requireContext } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { startMonthOf } from "@/lib/data";
import { AppProvider } from "@/components/AppProvider";
import { Sidebar } from "@/components/Sidebar";
import { Topbar } from "@/components/Topbar";
import { QuickChat } from "@/components/QuickChat";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireContext();
  const [members, cards, contacts] = await Promise.all([
    prisma.membership.findMany({
      where: { groupId: ctx.groupId },
      include: { user: { select: { name: true } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.card.findMany({ where: { groupId: ctx.groupId, archived: false }, orderBy: { createdAt: "asc" } }),
    prisma.contact.findMany({ where: { groupId: ctx.groupId }, orderBy: { name: "asc" }, select: { id: true, name: true, defaultPercent: true } }),
  ]);
  const people = members.map((m) => ({ userId: m.userId, name: m.user.name, color: m.color, role: m.role }));
  const cardList = cards.map((c) => {
    const owner = people.find((p) => p.userId === c.ownerId);
    return {
      id: c.id,
      ownerId: c.ownerId,
      closingDay: c.closingDay,
      dueDay: c.dueDay,
      label: `${c.bank} ${c.name}`.trim() + (owner && owner.userId !== ctx.user.id ? ` · ${owner.name}` : ""),
    };
  });

  return (
    <Suspense>
      <AppProvider viewerId={ctx.user.id} isOwner={ctx.membership.role === "OWNER"} people={people} cards={cardList} contacts={contacts} startMonth={startMonthOf(cards, ctx.user.id)}>
        <div className="shell">
          <Sidebar
            user={{ id: ctx.user.id, name: ctx.user.name, email: ctx.user.email }}
            group={{ id: ctx.groupId, name: ctx.groups.find((g) => g.id === ctx.groupId)?.name ?? "" }}
            groups={ctx.groups}
          />
          <main className="main">
            <Topbar />
            {children}
          </main>
        </div>
        <QuickChat />
      </AppProvider>
    </Suspense>
  );
}
