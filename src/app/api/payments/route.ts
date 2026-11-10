import { prisma } from "@/lib/db";
import { apiContext, body, handler, json } from "@/lib/api";
import { paymentSchema } from "@/lib/schemas";
import { assertCard, notFound } from "@/lib/guards";
import { monthLabel } from "@/lib/month";

/** Marca/desmarca uma conta ou fatura como paga no mês. Contas de reserva geram movimento na reserva. */
export const POST = handler(async (req: Request) => {
  const ctx = await apiContext();
  const { kind, refId, month, paid } = await body(req, paymentSchema);

  let reserveBill: { id: string; title: string; amount: number } | null = null;
  if (kind === "BILL") {
    const bill = await prisma.bill.findFirst({ where: { id: refId, groupId: ctx.groupId } });
    if (!bill) notFound("Conta");
    if (bill.category === "RESERVA") reserveBill = bill;
  } else {
    await assertCard(ctx.groupId, refId);
  }

  const key = { kind_refId_month: { kind, refId, month } };
  if (paid) {
    await prisma.payment.upsert({
      where: key,
      create: { groupId: ctx.groupId, kind, refId, month, paidById: ctx.user.id },
      update: {},
    });
    if (reserveBill) {
      await prisma.reserveMovement.upsert({
        where: { billId_month: { billId: reserveBill.id, month } },
        create: {
          groupId: ctx.groupId,
          userId: ctx.user.id,
          amount: reserveBill.amount,
          description: `${reserveBill.title} · ${monthLabel(month)}`,
          billId: reserveBill.id,
          month,
        },
        update: { amount: reserveBill.amount },
      });
    }
  } else {
    await prisma.payment.deleteMany({ where: { kind, refId, month } });
    if (reserveBill) await prisma.reserveMovement.deleteMany({ where: { billId: reserveBill.id, month } });
  }
  return json({ ok: true });
});
