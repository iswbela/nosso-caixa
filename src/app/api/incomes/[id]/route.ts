import { prisma } from "@/lib/db";
import { apiContext, body, handler, HttpError, json } from "@/lib/api";
import { incomeSchema } from "@/lib/schemas";
import { assertMember, notFound } from "@/lib/guards";

type P = { params: Promise<{ id: string }> };

async function load(id: string) {
  const ctx = await apiContext();
  const income = await prisma.income.findFirst({ where: { id, groupId: ctx.groupId } });
  if (!income) notFound("Renda");
  if (income.userId !== ctx.user.id && ctx.membership.role !== "OWNER") throw new HttpError(403, "Sem permissão");
  return { ctx, income };
}

export const PATCH = handler(async (req: Request, { params }: P) => {
  const { ctx, income } = await load((await params).id);
  const data = await body(req, incomeSchema.partial());
  if (data.userId) await assertMember(ctx.groupId, data.userId);
  const start = data.startMonth ?? income.startMonth;
  const end = data.endMonth === undefined ? income.endMonth : data.endMonth;
  if (end != null && end < start) throw new HttpError(400, "O último mês não pode ser antes do mês de início");
  const updated = await prisma.income.update({ where: { id: income.id }, data });
  return json(updated);
});

export const DELETE = handler(async (_req: Request, { params }: P) => {
  const { income } = await load((await params).id);
  await prisma.income.delete({ where: { id: income.id } });
  return json({ ok: true });
});
