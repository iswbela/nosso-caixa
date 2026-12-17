import { z } from "zod";
import { prisma } from "@/lib/db";
import { ACTIVE_PURCHASE } from "@/lib/data";
import { apiContext, body, handler, json } from "@/lib/api";
import { purchaseSchema } from "@/lib/schemas";
import { assertCard, purchaseColumns, shareData, shareFields, subcategoryFields } from "@/lib/guards";
import { brDay } from "@/lib/purchase-time";

const createSchema = purchaseSchema.extend({
  /**
   * Enviado pelo chat ao citar uma pessoa: o gasto dela costuma já estar na fatura (importada ou lançada antes).
   * Nesse caso só marca a compra existente, sem criar outra, para a fatura não mudar de valor.
   */
  reconcile: z.boolean().optional(),
});

const DAY = 86400000;

/** A mesma compra já lançada no cartão, ainda sem divisão: mesmo valor e parcelas, em data próxima. */
async function findSamePurchase(groupId: string, d: { cardId: string; amount: number; installments: number; firstMonth: number }, date: Date) {
  const candidates = await prisma.cardPurchase.findMany({
    where: {
      groupId,
      cardId: d.cardId,
      recurring: false,
      offInvoice: false,
      shared: false,
      splits: { none: {} },
      amount: d.amount,
      installments: d.installments,
      // parcelada: a 1ª parcela pode ter caído em faturas anteriores
      firstMonth: { gte: d.firstMonth - Math.max(1, d.installments - 1), lte: d.firstMonth + 1 },
      ...ACTIVE_PURCHASE,
    },
    select: { id: true, firstMonth: true, purchasedAt: true },
  });
  const gap = (c: { purchasedAt: Date }) => Math.abs(c.purchasedAt.getTime() - date.getTime());
  const near = d.installments > 1 ? candidates : candidates.filter((c) => gap(c) <= 3 * DAY);
  return near.sort((a, b) => Math.abs(a.firstMonth - d.firstMonth) - Math.abs(b.firstMonth - d.firstMonth) || gap(a) - gap(b))[0] ?? null;
}

/** A fatura importada do cartão já cobre essa data? Então o que não está nela não é uma compra nova. */
async function statementCovers(groupId: string, cardId: string, invoiceMonth: number, date: Date) {
  const last = await prisma.cardPurchase.aggregate({
    where: { groupId, cardId, import: { is: { undoneAt: null, invoiceMonth } } },
    _max: { purchasedAt: true },
  });
  return last._max.purchasedAt != null && date.getTime() <= last._max.purchasedAt.getTime();
}

export const POST = handler(async (req: Request) => {
  const ctx = await apiContext();
  const { reconcile, ...data } = await body(req, createSchema);
  const card = await assertCard(ctx.groupId, data.cardId);
  const share = await shareFields(ctx.groupId, card.ownerId, data.amount, { ...data, contactId: data.contactId ?? null });
  // compra de hoje (formulário, chat sem data ou "hoje"): guarda a hora em que foi lançada
  const now = new Date();
  const date = data.purchasedAt && brDay(data.purchasedAt) !== brDay(now) ? data.purchasedAt : now;
  const tagging = Boolean(reconcile && share.rows?.some((r) => r.contactId) && !data.recurring);

  if (tagging) {
    const same = await findSamePurchase(ctx.groupId, data, date);
    if (same) {
      const updated = await prisma.cardPurchase.update({ where: { id: same.id }, data: shareData(share, true) });
      return json({ ...updated, outcome: "matched" });
    }
  }

  const p = await prisma.cardPurchase.create({
    data: {
      ...purchaseColumns(data),
      ...(await subcategoryFields(ctx.groupId, data)),
      ...shareData(share, false),
      purchasedAt: date,
      offInvoice: data.offInvoice ?? (tagging && (await statementCovers(ctx.groupId, data.cardId, data.firstMonth, date))),
      installments: data.recurring ? 1 : data.installments,
      endMonth: data.recurring ? (data.endMonth ?? null) : null,
      groupId: ctx.groupId,
      createdById: ctx.user.id,
    },
  });
  return json({ ...p, outcome: "created" }, 201);
});
