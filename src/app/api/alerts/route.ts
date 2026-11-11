import { prisma } from "@/lib/db";
import { apiContext, body, handler, json } from "@/lib/api";
import { alertSchema, dayToDate } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/** Alertas do grupo: pendentes primeiro (os com data limite mais próxima no topo). */
export const GET = handler(async () => {
  const ctx = await apiContext();
  const items = await prisma.alert.findMany({
    where: { groupId: ctx.groupId },
    orderBy: [{ resolvedAt: { sort: "desc", nulls: "first" } }, { dueDate: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }],
    take: 200,
  });
  return json({ items });
});

export const POST = handler(async (req: Request) => {
  const ctx = await apiContext();
  const data = await body(req, alertSchema);
  const alert = await prisma.alert.create({
    data: {
      groupId: ctx.groupId,
      createdById: ctx.user.id,
      message: data.message,
      amount: data.amount,
      dueDate: data.dueDate ? dayToDate(data.dueDate) : null,
      resolvedAt: data.resolved ? new Date() : null,
    },
  });
  return json(alert, 201);
});
