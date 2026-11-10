import { prisma } from "@/lib/db";
import { apiContext, body, handler, json } from "@/lib/api";
import { settlementSchema } from "@/lib/schemas";
import { assertMember } from "@/lib/guards";

/** Marca como feito (ou desfaz) o acerto entre duas pessoas no mês. */
export const POST = handler(async (req: Request) => {
  const ctx = await apiContext();
  const { month, fromId, toId, amount, done } = await body(req, settlementSchema);
  await assertMember(ctx.groupId, fromId);
  await assertMember(ctx.groupId, toId);
  const where = { groupId_month_fromId_toId: { groupId: ctx.groupId, month, fromId, toId } };
  if (done) {
    await prisma.settlement.upsert({
      where,
      create: { groupId: ctx.groupId, month, fromId, toId, amount },
      update: { amount, doneAt: new Date() },
    });
  } else {
    await prisma.settlement.deleteMany({ where: { groupId: ctx.groupId, month, fromId, toId } });
  }
  return json({ ok: true });
});
