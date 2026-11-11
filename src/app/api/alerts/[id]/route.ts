import { prisma } from "@/lib/db";
import { apiContext, body, handler, json } from "@/lib/api";
import { alertSchema, dayToDate } from "@/lib/schemas";
import { notFound } from "@/lib/guards";

type P = { params: Promise<{ id: string }> };

async function load(id: string) {
  const ctx = await apiContext();
  const alert = await prisma.alert.findFirst({ where: { id, groupId: ctx.groupId } });
  if (!alert) notFound("Alerta");
  return alert;
}

export const PATCH = handler(async (req: Request, { params }: P) => {
  const alert = await load((await params).id);
  const { resolved, dueDate, ...rest } = await body(req, alertSchema.partial());
  const updated = await prisma.alert.update({
    where: { id: alert.id },
    data: {
      ...rest,
      ...(dueDate !== undefined ? { dueDate: dueDate ? dayToDate(dueDate) : null } : {}),
      ...(resolved !== undefined ? { resolvedAt: resolved ? (alert.resolvedAt ?? new Date()) : null } : {}),
    },
  });
  return json(updated);
});

export const DELETE = handler(async (_req: Request, { params }: P) => {
  const alert = await load((await params).id);
  await prisma.alert.delete({ where: { id: alert.id } });
  return json({ ok: true });
});
