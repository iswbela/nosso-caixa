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

export async function assertContact(groupId: string, contactId: string) {
  const c = await prisma.contact.findFirst({ where: { id: contactId, groupId } });
  if (!c) throw new HttpError(404, "Pessoa não encontrada");
  return c;
}

/** Impede duas pessoas com o mesmo nome no grupo (o chat identifica a pessoa pelo nome). */
export async function assertUniqueContactName(groupId: string, name: string, exceptId?: string) {
  const same = await prisma.contact.findFirst({
    where: { groupId, name: { equals: name, mode: "insensitive" }, ...(exceptId ? { id: { not: exceptId } } : {}) },
  });
  if (same) throw new HttpError(400, `Já existe uma pessoa chamada ${same.name}`);
}

/**
 * Normaliza a divisão de uma compra: com uma pessoa de fora (contactId + 50/100%),
 * com o grupo (shared) ou só de quem comprou. As duas formas não se misturam.
 */
export async function shareFields(
  groupId: string,
  d: { shared?: boolean; contactId?: string | null; contactPercent?: number },
): Promise<{ shared?: boolean; contactId?: string | null; contactPercent?: number }> {
  if (d.contactId) {
    const c = await assertContact(groupId, d.contactId);
    return { shared: false, contactId: c.id, contactPercent: d.contactPercent ?? c.defaultPercent };
  }
  if (d.contactId === null) return { shared: d.shared, contactId: null, contactPercent: 0 };
  // contactId não enviado: marcar como "do grupo" também desfaz a divisão com a pessoa
  if (d.shared) return { shared: true, contactId: null, contactPercent: 0 };
  return { shared: d.shared };
}

export async function assertBox(groupId: string, boxId: string) {
  const b = await prisma.reserveBox.findFirst({ where: { id: boxId, groupId } });
  if (!b) throw new HttpError(404, "Caixinha não encontrada");
  return b;
}

/** Planos "só meus" só aparecem para quem criou; os do grupo, para todos. */
export async function assertPlan(groupId: string, userId: string, planId: string) {
  const p = await prisma.plan.findFirst({ where: { id: planId, groupId, OR: [{ scope: "GROUP" }, { createdById: userId }] } });
  if (!p) throw new HttpError(404, "Planejamento não encontrado");
  return p;
}

/** Uma caixinha só pode estar ligada a um plano. */
export async function assertBoxFree(groupId: string, boxId: string, exceptPlanId?: string) {
  const box = await assertBox(groupId, boxId);
  const taken = await prisma.plan.findFirst({ where: { boxId, ...(exceptPlanId ? { id: { not: exceptPlanId } } : {}) } });
  if (taken) throw new HttpError(400, `A caixinha ${box.name} já está ligada ao plano ${taken.name}`);
  return box;
}

export function notFound(what = "Registro"): never {
  throw new HttpError(404, `${what} não encontrado`);
}
