import { prisma } from "@/lib/db";
import { apiContext, handler, HttpError, json } from "@/lib/api";
import { notFound } from "@/lib/guards";

type P = { params: Promise<{ id: string }> };

/** Desfaz a demissão: apaga as entradas da rescisão e devolve o fim que o salário tinha. */
export const DELETE = handler(async (_req: Request, { params }: P) => {
  const ctx = await apiContext();
  const t = await prisma.termination.findFirst({ where: { id: (await params).id, groupId: ctx.groupId } });
  if (!t) notFound("Demissão");
  if (t.userId !== ctx.user.id && ctx.membership.role !== "OWNER") throw new HttpError(403, "Sem permissão");
  await prisma.$transaction(async (tx) => {
    if (t.incomeId) await tx.income.update({ where: { id: t.incomeId }, data: { endMonth: t.previousEndMonth } });
    // as entradas da rescisão caem junto (onDelete: Cascade)
    await tx.termination.delete({ where: { id: t.id } });
  });
  return json({ ok: true });
});
