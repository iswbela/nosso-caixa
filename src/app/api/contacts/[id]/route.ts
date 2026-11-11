import { prisma } from "@/lib/db";
import { apiContext, body, handler, json } from "@/lib/api";
import { contactSchema } from "@/lib/schemas";
import { assertContact, assertUniqueContactName } from "@/lib/guards";

type P = { params: Promise<{ id: string }> };

export const PATCH = handler(async (req: Request, { params }: P) => {
  const ctx = await apiContext();
  const c = await assertContact(ctx.groupId, (await params).id);
  const data = await body(req, contactSchema.partial());
  if (data.name) await assertUniqueContactName(ctx.groupId, data.name, c.id);
  return json(await prisma.contact.update({ where: { id: c.id }, data }));
});

// Excluir a pessoa não apaga as compras: elas só deixam de ser divididas com ela.
export const DELETE = handler(async (_req: Request, { params }: P) => {
  const ctx = await apiContext();
  const c = await assertContact(ctx.groupId, (await params).id);
  await prisma.$transaction([
    prisma.cardPurchase.updateMany({ where: { contactId: c.id }, data: { contactPercent: 0 } }),
    prisma.contact.delete({ where: { id: c.id } }),
  ]);
  return json({ ok: true });
});
