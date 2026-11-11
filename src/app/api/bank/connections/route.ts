import { prisma } from "@/lib/db";
import { HttpError, apiContext, body, handler, json } from "@/lib/api";
import { bankConnectionSchema } from "@/lib/schemas";
import { creditCardAccounts, getItem } from "@/lib/pluggy";

// Conexões Open Finance do grupo. Guardamos só o id do item da Pluggy, nada de senha.

export const GET = handler(async () => {
  const ctx = await apiContext();
  const connections = await prisma.bankConnection.findMany({ where: { groupId: ctx.groupId }, orderBy: { createdAt: "asc" } });
  return json(connections);
});

export const POST = handler(async (req: Request) => {
  const ctx = await apiContext();
  const data = await body(req, bankConnectionSchema);
  const taken = await prisma.bankConnection.findUnique({ where: { itemId: data.itemId } });
  if (taken) throw new HttpError(400, taken.groupId === ctx.groupId ? "Essa conexão já foi adicionada." : "Essa conexão já está em uso.");
  // confere na Pluggy antes de salvar: o item existe e tem cartão de crédito
  const item = await getItem(data.itemId);
  const accounts = await creditCardAccounts(data.itemId);
  if (accounts.length === 0) throw new HttpError(400, "Essa conexão não tem nenhum cartão de crédito.");
  const created = await prisma.bankConnection.create({
    data: { groupId: ctx.groupId, createdById: ctx.user.id, itemId: data.itemId, label: data.label || item.connector?.name || "Open Finance" },
  });
  return json(created, 201);
});
