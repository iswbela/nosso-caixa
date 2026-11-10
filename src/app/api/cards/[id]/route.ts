import { prisma } from "@/lib/db";
import { apiContext, body, handler, json } from "@/lib/api";
import { cardSchema } from "@/lib/schemas";
import { assertCard, assertMember } from "@/lib/guards";

type P = { params: Promise<{ id: string }> };

export const PATCH = handler(async (req: Request, { params }: P) => {
  const ctx = await apiContext();
  const card = await assertCard(ctx.groupId, (await params).id);
  const data = await body(req, cardSchema.partial());
  if (data.ownerId) await assertMember(ctx.groupId, data.ownerId);
  const updated = await prisma.card.update({ where: { id: card.id }, data });
  return json(updated);
});

export const DELETE = handler(async (_req: Request, { params }: P) => {
  const ctx = await apiContext();
  const card = await assertCard(ctx.groupId, (await params).id);
  await prisma.$transaction([
    prisma.payment.deleteMany({ where: { kind: "INVOICE", refId: card.id } }),
    prisma.card.delete({ where: { id: card.id } }),
  ]);
  return json({ ok: true });
});
