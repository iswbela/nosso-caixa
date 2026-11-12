import { prisma } from "@/lib/db";
import { apiContext, body, handler, HttpError, json } from "@/lib/api";
import { terminationSchema } from "@/lib/schemas";
import { notFound } from "@/lib/guards";

type P = { params: Promise<{ id: string }> };

/** Registra a demissão: encerra o salário e cria as entradas da rescisão, fora da divisão. */
export const POST = handler(async (req: Request, { params }: P) => {
  const ctx = await apiContext();
  const income = await prisma.income.findFirst({ where: { id: (await params).id, groupId: ctx.groupId } });
  if (!income) notFound("Renda");
  if (income.userId !== ctx.user.id && ctx.membership.role !== "OWNER") throw new HttpError(403, "Sem permissão");
  if (income.terminationId) throw new HttpError(400, "Essa entrada já faz parte de uma rescisão");
  if (await prisma.termination.findFirst({ where: { incomeId: income.id } })) {
    throw new HttpError(400, "Essa renda já tem uma demissão registrada");
  }
  const data = await body(req, terminationSchema);
  if (data.lastSalaryMonth < income.startMonth) throw new HttpError(400, "O último salário não pode ser antes do início da renda");
  for (const it of data.items) {
    if (it.endMonth < it.startMonth) throw new HttpError(400, `${it.description}: o último mês não pode ser antes do primeiro`);
  }
  // não estende um salário que já tinha fim antes da demissão
  const newEnd = income.endMonth == null ? data.lastSalaryMonth : Math.min(income.endMonth, data.lastSalaryMonth);

  const termination = await prisma.$transaction(async (tx) => {
    const t = await tx.termination.create({
      data: {
        groupId: ctx.groupId,
        userId: income.userId,
        incomeId: income.id,
        kind: data.kind,
        date: data.date,
        previousEndMonth: income.endMonth,
      },
    });
    await tx.income.update({ where: { id: income.id }, data: { endMonth: newEnd } });
    await tx.income.createMany({
      data: data.items
        .filter((it) => it.amount > 0)
        .map((it) => ({
          groupId: ctx.groupId,
          userId: income.userId,
          description: it.description,
          amount: it.amount,
          startMonth: it.startMonth,
          endMonth: it.endMonth,
          excludeFromSplit: true,
          terminationId: t.id,
        })),
    });
    return t;
  });
  return json(termination, 201);
});
