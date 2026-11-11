import { prisma } from "@/lib/db";
import { HttpError, apiContext, handler, json } from "@/lib/api";
import { notFound } from "@/lib/guards";

type P = { params: Promise<{ id: string }> };

// Remove a conexão: os cartões são desvinculados e as compras já trazidas continuam onde estão.
export const DELETE = handler(async (_req: Request, { params }: P) => {
  const ctx = await apiContext();
  const conn = await prisma.bankConnection.findFirst({ where: { id: (await params).id, groupId: ctx.groupId } });
  if (!conn) notFound("Conexão");
  if (conn.createdById !== ctx.user.id && ctx.membership.role !== "OWNER") {
    throw new HttpError(403, "Só quem adicionou a conexão ou o dono do grupo pode removê-la");
  }
  await prisma.$transaction([
    prisma.card.updateMany({ where: { pluggyConnectionId: conn.id }, data: { pluggyConnectionId: null, pluggyAccountId: null, syncFrom: null } }),
    prisma.bankConnection.delete({ where: { id: conn.id } }),
  ]);
  return json({ ok: true });
});
