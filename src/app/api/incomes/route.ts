import { prisma } from "@/lib/db";
import { apiContext, body, handler, HttpError, json } from "@/lib/api";
import { incomeSchema } from "@/lib/schemas";
import { assertMember } from "@/lib/guards";

export const POST = handler(async (req: Request) => {
  const ctx = await apiContext();
  const data = await body(req, incomeSchema);
  const userId = data.userId || ctx.user.id;
  if (userId !== ctx.user.id && ctx.membership.role !== "OWNER") {
    throw new HttpError(403, "Só o dono do grupo lança renda de outras pessoas");
  }
  await assertMember(ctx.groupId, userId);
  if (data.endMonth != null && data.endMonth < data.startMonth) throw new HttpError(400, "O último mês não pode ser antes do mês de início");
  const income = await prisma.income.create({
    data: { ...data, userId, endMonth: data.endMonth ?? null, groupId: ctx.groupId },
  });
  return json(income, 201);
});
