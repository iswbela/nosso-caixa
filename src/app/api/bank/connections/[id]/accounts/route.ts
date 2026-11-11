import { prisma } from "@/lib/db";
import { apiContext, handler, json } from "@/lib/api";
import { notFound } from "@/lib/guards";
import { creditCardAccounts } from "@/lib/pluggy";

type P = { params: Promise<{ id: string }> };

// Cartões de crédito disponíveis na conexão, para vincular aos cartões do app.
export const GET = handler(async (_req: Request, { params }: P) => {
  const ctx = await apiContext();
  const conn = await prisma.bankConnection.findFirst({ where: { id: (await params).id, groupId: ctx.groupId } });
  if (!conn) notFound("Conexão");
  const accounts = await creditCardAccounts(conn.itemId);
  return json(accounts.map((a) => ({ id: a.id, name: a.marketingName || a.name, number: a.number ?? null, brand: a.creditData?.brand ?? null })));
});
