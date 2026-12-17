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

export interface SplitRow {
  contactId: string | null;
  userId: string | null;
  weight: number;
  amount: number;
}
export interface ShareInput {
  shared?: boolean;
  contactId?: string | null;
  contactPercent?: number;
  splitMode?: "EQUAL" | "SHARES" | "VALUES";
  ownerWeight?: number;
  splits?: SplitRow[];
}
/** Divisão já conferida. `rows` presente = troca as pessoas da compra por estas. */
export interface ShareFields {
  shared?: boolean;
  splitMode?: string;
  ownerWeight?: number;
  rows?: SplitRow[];
}

/**
 * Normaliza a divisão de uma compra: pela regra da casa (`shared`), com pessoas escolhidas (`splits`,
 * do grupo ou de fora) ou só de quem comprou. As duas primeiras formas não se misturam.
 * `contactId` + `contactPercent` é o atalho do chat e da importação (uma pessoa, meio a meio ou tudo dela).
 * `ownerId` é quem paga o cartão: não pode estar entre as pessoas. `amount` é o valor da compra (modo VALUES).
 */
export async function shareFields(groupId: string, ownerId: string, amount: number, d: ShareInput): Promise<ShareFields> {
  if (d.splits !== undefined) {
    const rows = d.splits.map((s) => ({ contactId: s.contactId || null, userId: s.userId || null, weight: s.weight, amount: s.amount }));
    const keys = rows.map((s) => (s.contactId ? `c:${s.contactId}` : `u:${s.userId}`));
    if (new Set(keys).size !== keys.length) throw new HttpError(400, "A mesma pessoa aparece duas vezes na divisão");
    if (rows.some((s) => s.userId === ownerId)) throw new HttpError(400, "Quem paga o cartão já entra na divisão");
    const contactIds = rows.flatMap((s) => (s.contactId ? [s.contactId] : []));
    if (contactIds.length && (await prisma.contact.count({ where: { groupId, id: { in: contactIds } } })) !== contactIds.length) {
      throw new HttpError(404, "Pessoa não encontrada");
    }
    const userIds = rows.flatMap((s) => (s.userId ? [s.userId] : []));
    if (userIds.length && (await prisma.membership.count({ where: { groupId, userId: { in: userIds } } })) !== userIds.length) {
      throw new HttpError(400, "Pessoa não faz parte do grupo");
    }
    const mode = rows.length ? (d.splitMode ?? "EQUAL") : "EQUAL";
    if (mode === "VALUES" && rows.reduce((s, r) => s + r.amount, 0) > amount) throw new HttpError(400, "Os valores passam do total da compra");
    return { shared: rows.length ? false : Boolean(d.shared), splitMode: mode, ownerWeight: rows.length ? (d.ownerWeight ?? 1) : 1, rows };
  }
  if (d.contactId) {
    const c = await assertContact(groupId, d.contactId);
    const all = (d.contactPercent ?? c.defaultPercent) >= 100;
    return { shared: false, splitMode: all ? "SHARES" : "EQUAL", ownerWeight: all ? 0 : 1, rows: [{ contactId: c.id, userId: null, weight: 1, amount: 0 }] };
  }
  if (d.contactId === null) return { shared: Boolean(d.shared), splitMode: "EQUAL", ownerWeight: 1, rows: [] };
  // sem pessoas enviadas: marcar como "da casa" também desfaz a divisão com as pessoas
  if (d.shared) return { shared: true, splitMode: "EQUAL", ownerWeight: 1, rows: [] };
  return d.shared === undefined ? {} : { shared: d.shared };
}

/** Dados do Prisma para gravar a divisão (`replace`: apaga as pessoas que já estavam na compra). */
export function shareData(s: ShareFields, replace: boolean) {
  const { rows, ...rest } = s;
  if (!rows) return rest;
  return { ...rest, splits: replace ? { deleteMany: {}, create: rows } : { create: rows } };
}

/** Tira do pedido o que não é coluna da compra (a divisão vai por `shareFields`). */
export function purchaseColumns<T extends ShareInput>(d: T): Omit<T, keyof ShareInput> {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { shared, contactId, contactPercent, splitMode, ownerWeight, splits, ...rest } = d;
  return rest;
}

/** Impede duas subcategorias com o mesmo nome na mesma categoria. */
export async function assertUniqueSubcategory(groupId: string, category: string, name: string, exceptId?: string) {
  const same = await prisma.subcategory.findFirst({
    where: { groupId, category, name: { equals: name, mode: "insensitive" }, ...(exceptId ? { id: { not: exceptId } } : {}) },
  });
  if (same) throw new HttpError(400, `Já existe a subcategoria ${same.name} nessa categoria`);
}

export async function assertSubcategory(groupId: string, id: string) {
  const s = await prisma.subcategory.findFirst({ where: { id, groupId } });
  if (!s) throw new HttpError(404, "Subcategoria não encontrada");
  return s;
}

/**
 * Categoria e subcategoria escolhidas para uma compra, já conferidas. Com subcategoria, a categoria é a dela.
 * Trocar a categoria sem mandar subcategoria tira a que estava (ela pertence à categoria antiga).
 */
export async function subcategoryFields(
  groupId: string,
  d: { category?: string | null; subcategoryId?: string | null },
  current?: { category: string | null },
): Promise<{ category?: string | null; subcategoryId?: string | null }> {
  if (d.subcategoryId) {
    const sub = await assertSubcategory(groupId, d.subcategoryId);
    return { category: sub.category, subcategoryId: sub.id };
  }
  if (d.subcategoryId === null) return { subcategoryId: null };
  if (d.category !== undefined && d.category !== current?.category) return { subcategoryId: null };
  return {};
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
