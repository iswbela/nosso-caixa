import { prisma } from "@/lib/db";
import { HttpError, apiContext, handler, json } from "@/lib/api";

type P = { params: Promise<{ id: string }> };

export const DELETE = handler(async (_req: Request, { params }: P) => {
  const ctx = await apiContext();
  const { id } = await params;
  const { count } = await prisma.categoryRule.deleteMany({ where: { id, groupId: ctx.groupId } });
  if (!count) throw new HttpError(404, "Palavra-chave não encontrada");
  return json({ ok: true });
});
