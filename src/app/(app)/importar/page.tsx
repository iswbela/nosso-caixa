import { requireContext } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { SPLIT_SELECT } from "@/lib/data";
import { pluggyEnabled } from "@/lib/pluggy";
import { ImportsView } from "./ImportsView";

const when = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const day = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "UTC" });

export default async function ImportPage() {
  const ctx = await requireContext();
  const [imports, connections, linked] = await Promise.all([
    prisma.statementImport.findMany({
      where: { groupId: ctx.groupId },
      orderBy: { createdAt: "desc" },
      take: 60,
      include: { purchases: { orderBy: [{ purchasedAt: "desc" }, { description: "asc" }], include: { splits: { select: SPLIT_SELECT, orderBy: { id: "asc" } } } } },
    }),
    prisma.bankConnection.findMany({ where: { groupId: ctx.groupId }, orderBy: { createdAt: "asc" } }),
    prisma.card.findMany({
      where: { groupId: ctx.groupId, pluggyConnectionId: { not: null } },
      select: { id: true, pluggyConnectionId: true, pluggyAccountId: true, syncFrom: true },
    }),
  ]);

  return (
    <ImportsView
      bank={{
        enabled: pluggyEnabled(),
        connections: connections.map((c) => ({
          id: c.id,
          label: c.label,
          createdById: c.createdById,
          lastSyncLabel: c.lastSyncAt ? when.format(c.lastSyncAt) : null,
          lastError: c.lastError,
        })),
        linked: linked.map((l) => ({
          id: l.id,
          connectionId: l.pluggyConnectionId,
          accountId: l.pluggyAccountId,
          syncFromLabel: l.syncFrom ? day.format(l.syncFrom) : null,
        })),
      }}
      imports={imports.map((i) => ({
        id: i.id,
        fileName: i.fileName,
        format: i.format,
        cardId: i.cardId,
        invoiceMonth: i.invoiceMonth,
        count: i.count,
        total: i.total,
        undone: i.undoneAt !== null,
        createdById: i.createdById,
        createdLabel: when.format(i.createdAt),
        undoneLabel: i.undoneAt ? when.format(i.undoneAt) : null,
        purchases: i.purchases.map((p) => ({
          id: p.id,
          cardId: p.cardId,
          description: p.description,
          amount: p.amount,
          installments: p.installments,
          firstMonth: p.firstMonth,
          recurring: p.recurring,
          endMonth: p.endMonth,
          shared: p.shared,
          splitMode: p.splitMode,
          ownerWeight: p.ownerWeight,
          splits: p.splits,
          offInvoice: p.offInvoice,
          dateLabel: day.format(p.purchasedAt),
        })),
      }))}
    />
  );
}
