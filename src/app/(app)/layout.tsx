import { Suspense } from "react";
import { cookies } from "next/headers";
import { requireContext } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { firstMonth, startMonthOf } from "@/lib/data";
import { AppProvider } from "@/components/AppProvider";
import { Sidebar } from "@/components/Sidebar";
import { Topbar } from "@/components/Topbar";
import { QuickChat } from "@/components/QuickChat";
import { MobileAdd } from "@/components/MobileAdd";
import { parseTabs, TABS_COOKIE } from "@/lib/nav";
import { FirstLoad } from "@/components/Loader";

type AppContext = Awaited<ReturnType<typeof requireContext>>;

// A sessão é conferida antes do Suspense, para quem não está logado ir direto para o login.
// O resto (dados do grupo e da página) carrega por trás da tela de carregamento em tela cheia.
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireContext();
  return (
    <Suspense fallback={<FirstLoad />}>
      <AppShell ctx={ctx}>{children}</AppShell>
    </Suspense>
  );
}

async function AppShell({ ctx, children }: { ctx: AppContext; children: React.ReactNode }) {
  const [members, cards, contacts, subcategories, first] = await Promise.all([
    prisma.membership.findMany({
      where: { groupId: ctx.groupId },
      include: { user: { select: { name: true } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.card.findMany({ where: { groupId: ctx.groupId, archived: false }, orderBy: { createdAt: "asc" } }),
    prisma.contact.findMany({ where: { groupId: ctx.groupId }, orderBy: { name: "asc" }, select: { id: true, name: true, defaultPercent: true, photo: true } }),
    prisma.subcategory.findMany({ where: { groupId: ctx.groupId }, orderBy: { name: "asc" }, select: { id: true, category: true, name: true } }),
    firstMonth(ctx.groupId, ctx.user.id),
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

  const jar = await cookies();
  const chatbot = jar.get("nc_chatbot")?.value === "1";
  const tabs = parseTabs(jar.get(TABS_COOKIE)?.value);
  const user = { id: ctx.user.id, name: ctx.user.name, email: ctx.user.email };
  const group = { id: ctx.groupId, name: ctx.groups.find((g) => g.id === ctx.groupId)?.name ?? "" };

  return (
    <AppProvider viewerId={ctx.user.id} isOwner={ctx.membership.role === "OWNER"} people={people} cards={cardList} contacts={contacts} subcategories={subcategories} startMonth={startMonthOf(cards, ctx.user.id)} firstMonth={first} initialChatbot={chatbot} initialTabs={tabs}>
      <div className="shell">
        <Sidebar user={user} group={group} groups={ctx.groups} />
        <main className="main">
          <Topbar user={user} group={group} />
          {children}
        </main>
      </div>
      <QuickChat />
      <MobileAdd />
    </AppProvider>
  );
}
