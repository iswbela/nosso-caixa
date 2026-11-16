import "server-only";
import { prisma } from "./db";
import { ACTIVE_PURCHASE } from "./data";
import { dayToDate } from "./schemas";
import { isSubscriptionCharge, isoDay, toPurchase } from "./open-finance";
import { PluggyError, getItem, transactionsSince } from "./pluggy";

// Traz as compras novas dos cartões vinculados ao Open Finance como compras PROVISÓRIAS.
// A fatura importada continua sendo a verdade: ao importar, cada provisória é trocada pela linha real.

const DAY = 86400000;
/** Nunca busca mais que isso para trás (o Open Finance traz os últimos dias; o resto vem pela fatura). */
const MAX_BACK_DAYS = 40;

export interface SyncResult {
  created: number;
  linked: number;
  removed: number;
  error: string | null;
}

const ITEM_ERRORS: Record<string, string> = {
  USER_AUTHORIZATION_EXPIRED: "A autorização do Meu Pluggy venceu. Entre em meu.pluggy.ai e renove a conexão.",
  USER_AUTHORIZATION_NOT_GRANTED: "A autorização no banco não foi concluída. Refaça a conexão em meu.pluggy.ai.",
  INVALID_CREDENTIALS: "O banco recusou o acesso. Refaça a conexão em meu.pluggy.ai.",
};

function friendly(e: unknown): string {
  if (e instanceof PluggyError) return e.message;
  console.error(e);
  return "Não foi possível falar com a Pluggy agora. Tente de novo mais tarde.";
}

export async function syncConnection(connectionId: string): Promise<SyncResult> {
  const conn = await prisma.bankConnection.findUniqueOrThrow({
    where: { id: connectionId },
    include: { cards: { where: { archived: false, pluggyAccountId: { not: null } } } },
  });
  const result: SyncResult = { created: 0, linked: 0, removed: 0, error: null };

  try {
    const item = await getItem(conn.itemId);
    if (item.status === "LOGIN_ERROR" || item.status === "OUTDATED") {
      const code = item.error?.code ?? "";
      result.error = ITEM_ERRORS[code] ?? item.error?.message ?? "A conexão com o banco está desatualizada. Renove em meu.pluggy.ai.";
    }

    for (const card of conn.cards) {
      const floor = Date.now() - MAX_BACK_DAYS * DAY;
      const fromMs = Math.max(card.syncFrom?.getTime() ?? floor, floor);
      const from = isoDay(new Date(fromMs).toISOString());
      const txs = await transactionsSince(card.pluggyAccountId!, from);

      const drafts = txs.map((t) => toPurchase(card, t)).flatMap((d) => ("skip" in d ? [] : [d]));
      // compras de antes do vínculo não entram (já vieram ou virão pela fatura importada)
      const wanted = drafts.filter((d) => d.date >= from);

      const existing = await prisma.cardPurchase.findMany({
        where: { cardId: card.id, recurring: false, purchasedAt: { gte: new Date(fromMs - 5 * DAY) }, ...ACTIVE_PURCHASE },
        select: { id: true, externalId: true, provisional: true, amount: true, installments: true, purchasedAt: true },
      });
      // assinaturas do cartão: a cobrança do mês já está na fatura, não vira compra nova
      const subs = await prisma.cardPurchase.findMany({
        where: { cardId: card.id, recurring: true, ...ACTIVE_PURCHASE },
        select: { amount: true, firstMonth: true, endMonth: true },
      });
      const known = new Set(existing.map((e) => e.externalId).filter(Boolean));
      const claimed = new Set<string>();

      for (const d of wanted) {
        if (known.has(d.externalId) || isSubscriptionCharge(d, subs)) continue;
        // A mesma compra já lançada à mão (chat/formulário) ou pela fatura: só liga as duas, sem duplicar.
        const when = dayToDate(d.date).getTime();
        const same = existing.find(
          (e) => !e.externalId && !claimed.has(e.id) && e.amount === d.amount && e.installments === d.installments && Math.abs(e.purchasedAt.getTime() - when) <= DAY,
        );
        if (same) {
          claimed.add(same.id);
          await prisma.cardPurchase.update({ where: { id: same.id }, data: { externalId: d.externalId } });
          result.linked++;
          continue;
        }
        await prisma.cardPurchase.create({
          data: {
            groupId: conn.groupId,
            cardId: card.id,
            createdById: card.ownerId,
            description: d.description,
            amount: d.amount,
            installments: d.installments,
            firstMonth: d.firstMonth,
            purchasedAt: d.at ? new Date(d.at) : dayToDate(d.date),
            externalId: d.externalId,
            provisional: true,
          },
        });
        known.add(d.externalId);
        result.created++;
      }

      // Compra que o banco cancelou antes de fechar a fatura: some do Open Finance, some daqui.
      // Com a conexão com problema (ou resposta vazia, que é como a Pluggy responde com a autorização vencida), não apaga nada.
      if (result.error || txs.length === 0) continue;
      const seen = new Set(wanted.map((d) => d.externalId));
      const gone = existing.filter((e) => e.provisional && e.externalId && !seen.has(e.externalId) && e.purchasedAt.getTime() >= fromMs + DAY);
      if (gone.length > 0) {
        await prisma.cardPurchase.deleteMany({ where: { id: { in: gone.map((g) => g.id) }, provisional: true } });
        result.removed += gone.length;
      }
    }
  } catch (e) {
    result.error = friendly(e);
  }

  await prisma.bankConnection.update({ where: { id: conn.id }, data: { lastSyncAt: new Date(), lastError: result.error } });
  return result;
}

/** Sincroniza todas as conexões (usado pela tarefa agendada). */
export async function syncAll(): Promise<{ connections: number; created: number; errors: number }> {
  const conns = await prisma.bankConnection.findMany({ select: { id: true } });
  let created = 0;
  let errors = 0;
  for (const c of conns) {
    const r = await syncConnection(c.id);
    created += r.created;
    if (r.error) errors++;
  }
  return { connections: conns.length, created, errors };
}
