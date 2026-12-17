import { prisma } from "@/lib/db";
import { HttpError, apiContext, body, handler, json } from "@/lib/api";
import { purchaseSchema } from "@/lib/schemas";
import { assertCard, notFound, purchaseColumns, shareData, shareFields, subcategoryFields } from "@/lib/guards";

type P = { params: Promise<{ id: string }> };

async function load(id: string) {
  const ctx = await apiContext();
  const p = await prisma.cardPurchase.findFirst({ where: { id, groupId: ctx.groupId }, include: { splits: true, card: { select: { ownerId: true } } } });
  if (!p) notFound("Compra");
  return { ctx, p };
}

export const PATCH = handler(async (req: Request, { params }: P) => {
  const { ctx, p } = await load((await params).id);
  const data = await body(req, purchaseSchema.partial());
  const ownerId = data.cardId ? (await assertCard(ctx.groupId, data.cardId)).ownerId : p.card.ownerId;
  const amount = data.amount ?? p.amount;
  const share = await shareFields(ctx.groupId, ownerId, amount, data);
  if (!share.rows) {
    // a divisão não mudou: confere se ela ainda vale com o novo cartão e o novo valor
    if (p.splits.some((s) => s.userId === ownerId)) {
      share.rows = p.splits.filter((s) => s.userId !== ownerId).map(({ contactId, userId, weight, amount }) => ({ contactId, userId, weight, amount }));
    }
    if (p.splitMode === "VALUES" && p.splits.reduce((s, r) => s + r.amount, 0) > amount) throw new HttpError(400, "Os valores da divisão passam do novo total da compra");
  }
  const updated = await prisma.cardPurchase.update({
    where: { id: p.id },
    data: { ...purchaseColumns(data), ...(await subcategoryFields(ctx.groupId, data, p)), ...shareData(share, true) },
    include: { splits: true },
  });
  return json(updated);
});

export const DELETE = handler(async (_req: Request, { params }: P) => {
  const { p } = await load((await params).id);
  await prisma.cardPurchase.delete({ where: { id: p.id } });
  return json({ ok: true });
});
