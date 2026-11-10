import { prisma } from "@/lib/db";
import { apiContext, body, handler, json } from "@/lib/api";
import { billSchema } from "@/lib/schemas";
import { assertMember, notFound } from "@/lib/guards";

type P = { params: Promise<{ id: string }> };

async function load(id: string) {
  const ctx = await apiContext();
  const bill = await prisma.bill.findFirst({ where: { id, groupId: ctx.groupId } });
  if (!bill) notFound("Conta");
  return { ctx, bill };
}

export const PATCH = handler(async (req: Request, { params }: P) => {
  const { ctx, bill } = await load((await params).id);
  const data = await body(req, billSchema.partial());
  if (data.payerId) await assertMember(ctx.groupId, data.payerId);
  const updated = await prisma.bill.update({ where: { id: bill.id }, data });
  return json(updated);
});

export const DELETE = handler(async (_req: Request, { params }: P) => {
  const { bill } = await load((await params).id);
  await prisma.$transaction([
    prisma.payment.deleteMany({ where: { kind: "BILL", refId: bill.id } }),
    prisma.bill.delete({ where: { id: bill.id } }),
  ]);
  return json({ ok: true });
});
