import { prisma } from "@/lib/db";
import { apiContext, body, handler, json } from "@/lib/api";
import { boxSchema } from "@/lib/schemas";
import { assertBox } from "@/lib/guards";

type Params = { params: Promise<{ id: string }> };

export const PATCH = handler(async (req: Request, { params }: Params) => {
  const ctx = await apiContext();
  const box = await assertBox(ctx.groupId, (await params).id);
  const data = await body(req, boxSchema.partial());
  await prisma.reserveBox.update({ where: { id: box.id }, data });
  return json({ ok: true });
});

/** Exclui a caixinha. Os movimentos não são apagados: voltam para a reserva geral. */
export const DELETE = handler(async (_req: Request, { params }: Params) => {
  const ctx = await apiContext();
  const box = await assertBox(ctx.groupId, (await params).id);
  await prisma.reserveBox.delete({ where: { id: box.id } });
  return json({ ok: true });
});
