import { prisma } from "@/lib/db";
import { HttpError, apiContext, body, handler, json } from "@/lib/api";
import { bankLinkSchema, dayToDate } from "@/lib/schemas";
import { assertCard, notFound } from "@/lib/guards";
import { isoDay } from "@/lib/open-finance";
import { creditCardAccounts } from "@/lib/pluggy";

// Vincula (ou desvincula) um cartão do app a um cartão de crédito de uma conexão Open Finance.
export const POST = handler(async (req: Request) => {
  const ctx = await apiContext();
  const data = await body(req, bankLinkSchema);
  const card = await assertCard(ctx.groupId, data.cardId);

  if (data.connectionId === null) {
    await prisma.card.update({ where: { id: card.id }, data: { pluggyConnectionId: null, pluggyAccountId: null, syncFrom: null } });
    return json({ ok: true });
  }

  const conn = await prisma.bankConnection.findFirst({ where: { id: data.connectionId, groupId: ctx.groupId } });
  if (!conn) notFound("Conexão");
  if (!data.accountId) throw new HttpError(400, "Escolha o cartão do banco");
  const accounts = await creditCardAccounts(conn.itemId);
  if (!accounts.some((a) => a.id === data.accountId)) throw new HttpError(400, "Esse cartão não pertence à conexão");
  const other = await prisma.card.findFirst({ where: { groupId: ctx.groupId, pluggyAccountId: data.accountId, id: { not: card.id } } });
  if (other) throw new HttpError(400, `Esse cartão do banco já está vinculado a ${`${other.bank} ${other.name}`.trim()}`);

  await prisma.card.update({
    where: { id: card.id },
    data: {
      pluggyConnectionId: conn.id,
      pluggyAccountId: data.accountId,
      // padrão: só compras de hoje em diante (as anteriores vêm pela fatura importada)
      syncFrom: data.syncFrom ?? dayToDate(isoDay(new Date().toISOString())),
    },
  });
  return json({ ok: true });
});
