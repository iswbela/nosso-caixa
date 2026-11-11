import { prisma } from "@/lib/db";
import { apiContext, body, handler, json } from "@/lib/api";
import { purchaseSchema } from "@/lib/schemas";
import { assertCard, notFound, shareFields } from "@/lib/guards";

type P = { params: Promise<{ id: string }> };

async function load(id: string) {
  const ctx = await apiContext();
  const p = await prisma.cardPurchase.findFirst({ where: { id, groupId: ctx.groupId } });
  if (!p) notFound("Compra");
  return { ctx, p };
}

export const PATCH = handler(async (req: Request, { params }: P) => {
  const { ctx, p } = await load((await params).id);
  const data = await body(req, purchaseSchema.partial());
  if (data.cardId) await assertCard(ctx.groupId, data.cardId);
  const share = await shareFields(ctx.groupId, data);
  const updated = await prisma.cardPurchase.update({ where: { id: p.id }, data: { ...data, ...share } });
  return json(updated);
});

export const DELETE = handler(async (_req: Request, { params }: P) => {
  const { p } = await load((await params).id);
  await prisma.cardPurchase.delete({ where: { id: p.id } });
  return json({ ok: true });
});
