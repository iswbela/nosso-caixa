import "server-only";
import { prisma } from "./db";
import { HttpError } from "./api";

export async function assertMember(groupId: string, userId: string) {
  const m = await prisma.membership.findUnique({ where: { userId_groupId: { userId, groupId } } });
  if (!m) throw new HttpError(400, "Pessoa não faz parte do grupo");
  return m;
}

export async function assertCard(groupId: string, cardId: string) {
  const c = await prisma.card.findFirst({ where: { id: cardId, groupId } });
  if (!c) throw new HttpError(404, "Cartão não encontrado");
  return c;
}

export function notFound(what = "Registro"): never {
  throw new HttpError(404, `${what} não encontrado`);
}
