import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { apiContext, body, handler, HttpError, json } from "@/lib/api";
import { planUpdateSchema } from "@/lib/schemas";
import { assertBoxFree, assertPlan } from "@/lib/guards";
import { PLAN_MAX_MONTHS } from "@/lib/plan";

type Params = { params: Promise<{ id: string }> };

export const PATCH = handler(async (req: Request, { params }: Params) => {
  const ctx = await apiContext();
  const plan = await assertPlan(ctx.groupId, ctx.user.id, (await params).id);
  const { createBox, boxId, snapshot, details, ...data } = await body(req, planUpdateSchema);
  if (data.targetMonth != null && (data.targetMonth < plan.startMonth || data.targetMonth > plan.startMonth + PLAN_MAX_MONTHS)) {
    throw new HttpError(400, "Escolha um mês entre o início do plano e os 3 anos seguintes");
  }
  if (boxId) await assertBoxFree(ctx.groupId, boxId, plan.id);

  // Mudou alguma resposta: a projeção muda por causa disso, então a comparação "desde a última vez" recomeça.
  const answersChanged = details !== undefined || Object.keys(data).some((k) => k !== "countLikely");
  await prisma.$transaction(async (tx) => {
    const box =
      createBox && !boxId && !plan.boxId
        ? await tx.reserveBox.create({
            data: {
              groupId: ctx.groupId,
              createdById: ctx.user.id,
              name: data.name ?? plan.name,
              goal: data.cost ?? plan.cost ?? 0,
              targetMonth: data.targetMonth ?? plan.targetMonth,
            },
          })
        : null;
    await tx.plan.update({
      where: { id: plan.id },
      data: {
        ...data,
        ...(details !== undefined ? { details: details ?? Prisma.DbNull } : {}),
        ...(box ? { boxId: box.id } : boxId !== undefined ? { boxId } : {}),
        ...(snapshot ? { snapshot } : answersChanged ? { snapshot: Prisma.DbNull } : {}),
      },
    });
  });
  return json({ ok: true });
});

/** Exclui o plano. A caixinha vinculada continua na reserva. */
export const DELETE = handler(async (_req: Request, { params }: Params) => {
  const ctx = await apiContext();
  const plan = await assertPlan(ctx.groupId, ctx.user.id, (await params).id);
  await prisma.plan.delete({ where: { id: plan.id } });
  return json({ ok: true });
});
