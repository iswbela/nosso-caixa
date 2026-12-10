import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { apiContext, body, handler, HttpError, json } from "@/lib/api";
import { planSchema } from "@/lib/schemas";
import { assertBoxFree } from "@/lib/guards";
import { currentMonth } from "@/lib/month";
import { PLAN_MAX_MONTHS } from "@/lib/plan";

export const POST = handler(async (req: Request) => {
  const ctx = await apiContext();
  const { createBox, boxId, details, ...data } = await body(req, planSchema);
  const startMonth = currentMonth();
  if (data.targetMonth < startMonth || data.targetMonth > startMonth + PLAN_MAX_MONTHS) {
    throw new HttpError(400, "Escolha um mês entre agora e os próximos 3 anos");
  }
  if (boxId) await assertBoxFree(ctx.groupId, boxId);

  const plan = await prisma.$transaction(async (tx) => {
    const box =
      createBox && !boxId
        ? await tx.reserveBox.create({
            data: { groupId: ctx.groupId, createdById: ctx.user.id, name: data.name, goal: data.cost ?? 0, targetMonth: data.targetMonth },
          })
        : null;
    return tx.plan.create({ data: { ...data, details: details ?? Prisma.DbNull, startMonth, groupId: ctx.groupId, createdById: ctx.user.id, boxId: box?.id ?? boxId ?? null } });
  });
  return json({ id: plan.id }, 201);
});
