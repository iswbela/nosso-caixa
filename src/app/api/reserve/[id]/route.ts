import { prisma } from "@/lib/db";
import { apiContext, handler, json } from "@/lib/api";
import { notFound } from "@/lib/guards";

export const DELETE = handler(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await apiContext();
  const mv = await prisma.reserveMovement.findFirst({ where: { id: (await params).id, groupId: ctx.groupId } });
  if (!mv) notFound("Movimento");
  await prisma.reserveMovement.delete({ where: { id: mv.id } });
  if (mv.billId && mv.month != null) {
    await prisma.payment.deleteMany({ where: { kind: "BILL", refId: mv.billId, month: mv.month } });
  }
  return json({ ok: true });
});
